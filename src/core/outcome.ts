/**
 * T12 outcome rules: hard failures, R11 `battleOutcome`, R12 attribution.
 *
 * Sources: T2 §6.1/§6.2/§6.4/§7 and T4 §3 rules 6-9. All functions are pure
 * reads except the explicit `resolve*` writers, which still return a new
 * immutable state. No DOM/React/Electron, no randomness, no time.
 */
import { appendNote } from './events'
import { updateState, writeField, type PatchResult } from './state'
import type {
  ActionId,
  Attribution,
  BattleOutcome,
  Event,
  FailureCode,
  GameState,
} from './types'

/** T4 §1.4 action -> attribution mapping. */
const ATTRIBUTION_BY_ACTION: Readonly<Record<string, Attribution>> = {
  'A12-BACKWATER': 'backwater',
  'A12-CAVALRY': 'cavalry',
  'A12-FORESIGHT': 'foresight',
}

const ATTRIBUTION_REASON_KEY: Readonly<Record<Attribution, string>> = {
  backwater: 'ACT_ATTR_BACKWATER',
  cavalry: 'ACT_ATTR_CAVALRY',
  foresight: 'ACT_ATTR_FORESIGHT',
}

/** `cavalryLossRate = (3 - strength) / 3`; `destroyed` counts as 1.0. */
export function cavalryLossRate(state: GameState): number {
  if (state.hanCavalry.status === 'destroyed') return 1
  return (3 - state.hanCavalry.strength) / 3
}

/**
 * T2 §6.2 hard failures. `turnIndex` defaults to the state's own index; the
 * reducer passes the *prospective* next index so the R10 camp deadline is
 * checked as `turnIndex > 10` before the turn counter is advanced (T4 §3
 * rule 3e, T2 §13.7).
 */
export function checkHardFail(
  state: GameState,
  turnIndex: number = state.turnIndex,
): FailureCode | null {
  if (state.supply <= 0) return 'supply'
  if (state.morale <= 15) return 'rout'
  if (state.hanCavalry.status === 'destroyed') return 'cavalry'
  if (turnIndex > 10 && !state.zhaoCamp.captured) return 'camp'
  return null
}

/** T2 §6.1 "four conditions"; pure read. */
export function fourConditionsMet(state: GameState): boolean {
  return (
    state.intel === 2 &&
    state.zhaoSortie === 'full' &&
    state.hanCavalry.committed &&
    state.hanCavalry.strength >= 1 &&
    state.zhaoCamp.captured &&
    state.zhaoCamp.flag === 'full'
  )
}

/** Cost line from T2 §6.1: any hit caps the result at `pyrrhic`. */
export function costHit(state: GameState): boolean {
  return (
    state.supply < 15 ||
    state.morale < 30 ||
    state.zhaoMain.escaped ||
    cavalryLossRate(state) >= 0.5
  )
}

/**
 * T2 §6.1 O1-O6, short-circuit in order; the final `pyrrhic` is O5/O6 and the
 * `defeat` fallthrough is unreachable because O1-O3 cover every other state.
 */
export function resolveBattleOutcome(state: GameState): BattleOutcome {
  if (state.failureLocked !== null) return 'defeat'
  if (!state.zhaoCamp.captured) return 'defeat'
  if (!state.zhaoMain.routed) return 'defeat'

  const four = fourConditionsMet(state)
  const cost = costHit(state)

  if (four && !cost) return 'historical'
  if (four && cost) return 'pyrrhic'
  return 'pyrrhic'
}

/** T4 §3 rule 13: only a captured camp opens R11. */
export function entersR11(state: GameState): boolean {
  return state.zhaoCamp.captured
}

/**
 * R11 settlement (T4 §3 rule 7/8): write `routed`, then `escaped`, then the
 * single `battleOutcome`, all in one activation.
 *
 * `zhaoStrengthBefore` is the Zhao strength before the R11 action's own
 * losses; it drives the `A11-PURSUE` last-stand and `A11-PINCER` collision
 * overrides.
 */
export function resolveR11(
  state: GameState,
  actionId: ActionId,
  zhaoStrengthBefore: number,
): PatchResult {
  const lastStand =
    (actionId === 'A11-PURSUE' && zhaoStrengthBefore >= 3) ||
    (actionId === 'A11-PINCER' && zhaoStrengthBefore >= 4)
  const gap = actionId === 'A11-GAP'

  const routed =
    !lastStand &&
    state.zhaoCamp.captured &&
    state.zhaoCamp.flag !== 'none' &&
    state.zhaoMain.strength <= 3
  const escaped = gap || state.zhaoCamp.flag !== 'full' || state.intel < 2

  let current = state
  const events: Event[] = []

  if (current.zhaoMain.engaged) {
    const routedPatch = writeField(current, 'zhaoMain.routed', routed, 'ZHAO_ROUT')
    current = routedPatch.state
    events.push(...routedPatch.events)

    const escapedPatch = writeField(current, 'zhaoMain.escaped', escaped, 'ZHAO_ESCAPE')
    current = escapedPatch.state
    events.push(...escapedPatch.events)
  }

  if (lastStand) {
    const note = appendNote(current, 'ZHAO_LAST_STAND', actionId)
    current = note.state
    events.push(...note.events)
  }

  const outcome = resolveBattleOutcome(current)
  const written = writeField(current, 'battleOutcome', outcome, 'BATTLE_OUTCOME')

  return {
    state: written.state,
    events: [...events, ...written.events],
  }
}

/** T2 §7: attribution never changes the battle result. */
export function attributionForAction(actionId: ActionId): Attribution | null {
  return ATTRIBUTION_BY_ACTION[actionId] ?? null
}

/**
 * Whether the player's own log supports the claimed attribution. A mismatch
 * is logged as `ATTR_CONTRADICTION` and only lowers the review score
 * (T2 §7/§8.1); the engine never edits the result.
 */
export function attributionConsistent(state: GameState, attribution: Attribution): boolean {
  switch (attribution) {
    case 'backwater':
      return state.hanMain.noRetreat
    case 'cavalry':
      return state.hanCavalry.strength >= 2
    case 'foresight':
      return fourConditionsMet(state)
  }
}

/**
 * Write R12's single `reportAttribution`. The reducer appends `score` after
 * this, so this function deliberately does not score.
 */
export function resolveAttribution(state: GameState, actionId: ActionId): PatchResult {
  const attribution = attributionForAction(actionId)
  if (attribution === null) {
    throw new Error(`not an attribution action: ${String(actionId)}`)
  }
  if (state.battleOutcome === null) {
    throw new Error('reportAttribution requires a battleOutcome')
  }

  let current = state
  const events: Event[] = []

  if (state.reportAttribution !== attribution) {
    const written = updateState(
      current,
      { reportAttribution: attribution },
      ATTRIBUTION_REASON_KEY[attribution],
    )
    current = written.state
    events.push(...written.events)
  }

  if (!attributionConsistent(current, attribution)) {
    const note = appendNote(current, 'ATTR_CONTRADICTION', attribution)
    current = note.state
    events.push(...note.events)
  }

  return { state: current, events }
}
