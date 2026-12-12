/**
 * T12 camp resolution (T4 §3 rules 1-3, 7-9).
 *
 * `resolveCamp` implements T4 §3 rule 3a-3e in order:
 *   3a precheck (engaged | routed | escaped) -> otherwise captured=false;
 *   3b attack cost by `guard` (with the R-1 depth discount and the R-7
 *      cavalry-destroyed stop);
 *   3c Zhao rescue (engaged, no line, depth<=1) -> retaken + cavalry -2;
 *   3d success (captured, cutOff, grain, morale, Zhao -1, zone->camp);
 *   3e the turn-10 deadline itself lives in `outcome.ts#checkHardFail`.
 *
 * Pure: no DOM, React, Electron, randomness or time.
 */
import { appendNote } from './events'
import { updateState, writeField, type PatchResult } from './state'
import type { ActionId, Event, GameState } from './types'

/** Camp attacks that share the §3 rule-3 pipeline. */
export type CampAttack = 'flagtower' | 'gate' | 'fire' | 'storm' | 'early'

const ATTACK_REASON_KEY: Readonly<Record<CampAttack, string>> = {
  flagtower: 'ACT_TAKE_FLAGTOWER',
  gate: 'ACT_TAKE_GATE',
  fire: 'ACT_FIRE_CAMP',
  storm: 'ACT_STORM_CAMP',
  early: 'ACT_STORM_EARLY',
}

/** T4 §3 rule 1 / T2 §2.3 rule 10: no capture while the main army holds camp. */
export function campPrecheckPasses(state: GameState): boolean {
  return state.zhaoMain.engaged || state.zhaoMain.routed || state.zhaoMain.escaped
}

/**
 * Apply cavalry losses, setting `destroyed` at zero (T2 §2.1, T4 §3 rule 3b
 * R-7). Backwater annihilation costs one more `morale -25` (T2 §1.2, §6.4.3)
 * the first time the banner's last cavalry is wiped out.
 */
export function applyCavalryDamage(
  state: GameState,
  amount: number,
  reasonKey: string,
): PatchResult {
  if (amount <= 0) return { state, events: [] }

  const before = state.hanCavalry.strength
  const next = Math.max(0, before - amount)
  if (next === before) return { state, events: [] }

  let current = state
  const events: Event[] = []
  const strength = writeField(current, 'hanCavalry.strength', next, reasonKey)
  current = strength.state
  events.push(...strength.events)

  if (next === 0 && current.hanCavalry.status !== 'destroyed') {
    const status = writeField(current, 'hanCavalry.status', 'destroyed', 'CAVALRY_DESTROYED')
    current = status.state
    events.push(...status.events)

    if (current.hanMain.noRetreat) {
      const morale = updateState(
        current,
        { morale: current.morale - 25 },
        'CAVALRY_DESTROYED',
      )
      current = morale.state
      events.push(...morale.events)
    }
  }

  return { state: current, events }
}

/** Optional action-settlement facts the raw state no longer carries. */
export interface CampContext {
  /** Main-army strength before the action's own `主 -1` was paid. */
  readonly mainStrengthBefore?: number
}

/**
 * Resolve a camp attack. Callers have already paid the action's own supply /
 * morale cost (and, for `S-STORM`/`A10-STORM`, forced `engaged=true`).
 */
export function resolveCamp(
  state: GameState,
  attack: CampAttack,
  context: CampContext = {},
): PatchResult {
  // `A6-STORM` is always thrown back: Zhao's main army still holds camp
  // (T4 §1.2, §3 rule 1), so it never reaches the cost branch.
  if (attack === 'early') {
    const note = appendNote(state, 'CAMP_PRECHECK_FAILED', attack)
    const retaken = writeField(note.state, 'zhaoCamp.retaken', true, 'ACT_STORM_EARLY')
    const damaged = applyCavalryDamage(retaken.state, 2, 'ACT_STORM_EARLY')
    return {
      state: damaged.state,
      events: [...note.events, ...retaken.events, ...damaged.events],
    }
  }

  if (!campPrecheckPasses(state)) {
    return appendNote(state, 'CAMP_PRECHECK_FAILED', attack)
  }

  if (attack === 'storm') return resolveStorm(state, context)

  return resolveCampAttack(state, attack)
}

/** R10 strong attack (`A10-STORM` / `S-STORM`, T4 §1.5 N-2). */
function resolveStorm(state: GameState, context: CampContext): PatchResult {
  const mainStrength = context.mainStrengthBefore ?? state.hanMain.strength
  const success = state.zhaoCamp.guard <= 2 && mainStrength >= 2
  if (!success) {
    return appendNote(state, 'SIEGE_OUTCOME', 'failed')
  }

  const strength = Math.min(3, state.zhaoMain.strength)
  const rewards = updateState(
    state,
    {
      supply: state.supply + 2,
      morale: state.morale + 4,
      flagCap: 'partial',
      zhaoMain: { strength, routed: true },
      zhaoCamp: { captured: true, retaken: false, flag: 'partial' },
    },
    'SIEGE_OUTCOME',
  )
  const note = appendNote(rewards.state, 'SIEGE_OUTCOME', 'captured')
  return {
    state: note.state,
    events: [...rewards.events, ...note.events],
  }
}

/** R9 `A9-*` camp attack (T4 §1.3 + §3 rules 3b-3d). */
function resolveCampAttack(
  state: GameState,
  attack: Exclude<CampAttack, 'storm' | 'early'>,
): PatchResult {
  const reasonKey = ATTACK_REASON_KEY[attack]
  const guard = state.zhaoCamp.guard
  const depth = state.zhaoMain.depth

  let current = state
  const events: Event[] = []

  // 3b — attack cost. `A9-FIRE` spreads the garrison and costs no cavalry.
  let success = true
  if (attack === 'fire') {
    const nextGuard = Math.max(1, guard - 1)
    const guardPatch = writeField(current, 'zhaoCamp.guard', nextGuard, reasonKey)
    current = guardPatch.state
    events.push(...guardPatch.events)
  } else {
    let cost = guard === 1 ? 1 : 2
    if (guard === 3 && current.hanCavalry.strength < 3) {
      success = false
      cost = 1
    }
    // R-1: depth 2 only helps a successful R9 flagtower/gate attack.
    // Bribed camp intel (`camp` tag) provides the same -1 relief when depth < 2.
    if (success && depth === 2) {
      cost = Math.max(0, cost - 1)
    } else if (success && current.intelTags.includes('camp')) {
      cost = Math.max(0, cost - 1)
      const note = appendNote(current, 'INTEL_CAMP_DISCOUNT', attack)
      current = note.state
      events.push(...note.events)
    }

    const damaged = applyCavalryDamage(current, cost, 'CAMP_ATTACK_COST')
    current = damaged.state
    events.push(...damaged.events)

    // R-7: any attack reduction reaching zero cancels the capture outright.
    if (current.hanCavalry.strength <= 0) {
      return { state: current, events }
    }
  }

  // 3c — Zhao rescue. `depth=2` is too far; a held line blocks rescue too.
  const rescue = current.zhaoMain.engaged && !current.hanMain.lineHeld && depth <= 1
  if (rescue) {
    const retaken = updateState(
      current,
      { zhaoCamp: { captured: false, retaken: true }, hanCavalry: { zone: 'hills' } },
      'CAMP_RETAKEN',
    )
    const damaged = applyCavalryDamage(retaken.state, 2, 'CAMP_RETAKEN')
    const note = appendNote(damaged.state, 'ZHAO_RESCUE', attack)
    return {
      state: note.state,
      events: [...events, ...retaken.events, ...damaged.events, ...note.events],
    }
  }
  if (!current.hanMain.lineHeld && depth === 2) {
    const note = appendNote(current, 'ZHAO_TOO_FAR', attack)
    current = note.state
    events.push(...note.events)
  }

  if (!success) {
    const note = appendNote(current, 'CAMP_ATTACK_FAILED', attack)
    return { state: note.state, events: [...events, ...note.events] }
  }

  // 3d — capture. `guard` keeps its stored value (T4 §3 R-8); only the display
  // layer marks the camp cleared.
  const grain = current.granaryBurned ? 0 : current.splitRaid ? 2 : 8
  const baseMorale = attack === 'flagtower' ? 12 : attack === 'gate' ? 8 : 6
  const moraleGain = current.zhaoTurnedEarly ? baseMorale - 4 : baseMorale
  const nextFlagCap = attack === 'flagtower' ? current.flagCap : 'partial'

  const captured = updateState(
    current,
    {
      supply: current.supply + grain,
      morale: current.morale + moraleGain,
      flagCap: nextFlagCap,
      hanCavalry: { zone: 'camp' },
      zhaoMain: {
        strength: current.zhaoMain.strength - 1,
        cutOff: true,
      },
      zhaoCamp: { captured: true, retaken: false },
    },
    'CAMP_CAPTURED',
  )
  const note = appendNote(captured.state, 'ZHAO_CUT_OFF', attack)

  return {
    state: note.state,
    events: [...events, ...captured.events, ...note.events],
  }
}

/** R9/R10 camp attacks; exported for tests and the outcome reader. */
export function campAttackForAction(actionId: ActionId): CampAttack | null {
  switch (actionId) {
    case 'A6-STORM':
      return 'early'
    case 'A9-FLAGTOWER':
      return 'flagtower'
    case 'A9-GATE':
      return 'gate'
    case 'A9-FIRE':
      return 'fire'
    case 'A10-STORM':
    case 'S-STORM':
      return 'storm'
    default:
      return null
  }
}
