/**
 * T12 Zhao AI (T4 §2). Deterministic, no randomness, no time dependency.
 *
 * - `probeOf` reads the *turn-start* value and is never recomputed after the
 *   action settles (T4 §2.1, R-13).
 * - `resolveGate` owns the R6 threshold gate and freezes `zhaoSortie` /
 *   `gateScore` / `guard` (T4 §2.3).
 * - `resolveZhaoAI` is the single per-turn reaction entry: R1-R5 adjust
 *   nothing but probes/notes, R6 runs the gate, R7-R11 follow the fixed table
 *   and write `zhaoMain.depth` only in R6-R8.
 *
 * Contract note: T7's nominal `resolveZhaoAI(stateAtTurnStart, action)`
 * signature cannot both read turn-start values (probe, R7 forced conditions)
 * and post-action values (gate score, line held, attrition). This module takes
 * both explicitly rather than re-deriving either.
 */
import { appendNote } from './events'
import { updateState, writeField, type PatchResult } from './state'
import type { ActionId, Event, GameState, ZhaoSortie } from './types'

/** T4 §2.1 tier boundaries: <50 / 50-64 / >=65. */
export function tierOf(zhaoConfidence: number): 0 | 1 | 2 {
  if (zhaoConfidence < 50) return 0
  if (zhaoConfidence < 65) return 1
  return 2
}

/** Four actions do not carry a useful probe into Zhao's camp this turn. */
const PROBE_OVERRIDES: ReadonlySet<ActionId> = new Set<ActionId>([
  'A1-FEINT',
  'A3-RUSH',
  'A3-STEADY',
  'A4-TERRAIN',
])

/** T4 §2.1: `tier(startConfidence) - startAlert`, clamped 0-2. */
export function probeOf(stateAtTurnStart: GameState, actionId: ActionId): 0 | 1 | 2 {
  if (PROBE_OVERRIDES.has(actionId)) return 0
  const raw = tierOf(stateAtTurnStart.zhaoConfidence) - stateAtTurnStart.zhaoAlert
  return Math.max(0, Math.min(2, raw)) as 0 | 1 | 2
}

/** T2 §5.1 / T4 §2.3 gate formula. Pure read. */
export function computeGateScore(state: GameState): number {
  let score = state.zhaoConfidence
  if (state.hanShowedWeakness) score += 6
  if (state.hanHiddenBanner) score += 4
  if (state.supply < 15) score += 5
  score -= state.zhaoAlert * 4
  if (state.hanMain.formation === '据险') score -= 6
  return score
}

/** `>=70 full`, `55-69 partial`, `<55 none` (T4 §2.3, short-circuit order). */
export function gateSortieOf(score: number): ZhaoSortie {
  if (score >= 70) return 'full'
  if (score >= 55) return 'partial'
  return 'none'
}

/** Guard tiers: full -> 1, partial -> 2, none -> 3. */
export function gateGuardOf(sortie: ZhaoSortie): 1 | 2 | 3 {
  if (sortie === 'full') return 1
  if (sortie === 'partial') return 2
  return 3
}

/**
 * R6 gate settlement. Only valid on turn 6; writes `gateScore`,
 * `zhaoSortie`, `guard`, `committed`, `zone` and (for the siege branch)
 * `siegeBranch` in one deterministic order.
 */
export function resolveGate(state: GameState): PatchResult & { readonly gateScore: number } {
  if (state.turnIndex !== 6) {
    return { state, events: [], gateScore: state.gateScore ?? 0 }
  }

  const gateScore = computeGateScore(state)
  const sortie = gateSortieOf(gateScore)
  const guard = gateGuardOf(sortie)
  const committed = sortie !== 'none'

  let current = state
  const events: Event[] = []

  const reasonKey = gateReasonKey(sortie)
  const scores = updateState(current, { gateScore, zhaoSortie: sortie }, reasonKey)
  current = scores.state
  events.push(...scores.events)

  const camp = updateState(
    current,
    {
      zhaoCamp: { guard },
      zhaoMain: { committed, zone: committed ? 'bank' : 'camp' },
    },
    reasonKey,
  )
  current = camp.state
  events.push(...camp.events)

  if (sortie === 'none' && !current.siegeBranch) {
    const siege = writeField(current, 'siegeBranch', true, 'ZHAO_GATE_NONE')
    current = siege.state
    events.push(...siege.events)
  }

  return { state: current, events, gateScore }
}

function gateReasonKey(sortie: ZhaoSortie): string {
  if (sortie === 'full') return 'ZHAO_GATE_FULL'
  if (sortie === 'partial') return 'ZHAO_GATE_PARTIAL'
  return 'ZHAO_GATE_NONE'
}

/**
 * Single per-turn Zhao reaction. `stateAtTurnStart` is the state before this
 * turn's action (used for `probeOf` and R7 forced conditions); `state` is the
 * post-action state.
 */
export function resolveZhaoAI(
  state: GameState,
  stateAtTurnStart: GameState,
  action: { readonly id: ActionId },
): PatchResult {
  const turn = state.turnIndex

  if (turn >= 1 && turn <= 5) return resolveEarlyTurns(state, stateAtTurnStart, action.id)
  if (turn === 6) return resolveTurnSix(state, action.id)
  if (turn === 7) return resolveTurnSeven(state, stateAtTurnStart, action.id)
  if (turn === 8) return resolveTurnEight(state, action.id)
  if (turn === 9) return resolveTurnNine(state)
  if (turn === 10) return resolveTurnTen(state)
  return { state, events: [] }
}

function resolveEarlyTurns(
  state: GameState,
  stateAtTurnStart: GameState,
  actionId: ActionId,
): PatchResult {
  if (state.turnIndex !== 5) return { state, events: [] }

  let current = state
  const events: Event[] = []

  const probe = probeOf(stateAtTurnStart, actionId)
  const probeNote = appendNote(current, 'ZHAO_PROBE_TIER', probe)
  current = probeNote.state
  events.push(...probeNote.events)

  if (actionId === 'A5-WEAKNESS' && probe >= 2) {
    const contact = updateState(current, { morale: current.morale - 4 }, 'ZHAO_PROBE_CONTACT')
    current = contact.state
    events.push(...contact.events)
  }

  return { state: current, events }
}

function resolveTurnSix(state: GameState, actionId: ActionId): PatchResult {
  let current = state
  const events: Event[] = []

  const gate = resolveGate(current)
  current = gate.state
  events.push(...gate.events)

  if (actionId === 'A6-FEIGN') {
    if (current.zhaoSortie === 'none') {
      const note = appendNote(current, 'ZHAO_NO_CHASE')
      current = note.state
      events.push(...note.events)
    } else {
      const depth = Math.min(2, current.zhaoMain.depth + 1)
      const wrote = writeField(current, 'zhaoMain.depth', depth, 'ZHAO_DEEP_CHASE')
      current = wrote.state
      events.push(...wrote.events)
    }
  }

  return { state: current, events }
}

function formationHoldsLine(state: GameState): boolean {
  switch (state.hanMain.formation) {
    case '背水':
      return true
    case '据险':
      return state.intel >= 1
    case '半背水':
      return state.intel === 2
    case null:
      return false
  }
}

function resolveTurnSeven(
  state: GameState,
  stateAtTurnStart: GameState,
  actionId: ActionId,
): PatchResult {
  if (state.zhaoSortie === 'none') return { state, events: [] }

  let current = state
  const events: Event[] = []
  const charge = actionId === 'A7-CHARGE'

  const engaged = updateState(
    current,
    { zhaoMain: { engaged: true, zone: 'bank' }, hanMain: { engaged: true } },
    'ZHAO_ENGAGE',
  )
  current = engaged.state
  events.push(...engaged.events)

  // The -6 total-attack cost is already inside A7-CHARGE's -10 (T4 §0 rule 10).
  if (!charge) {
    const attack = updateState(current, { morale: current.morale - 6 }, 'ZHAO_ENGAGE')
    current = attack.state
    events.push(...attack.events)
  }

  if (actionId === 'A7-WITHDRAW') {
    const depth = Math.min(2, current.zhaoMain.depth + 1)
    const wrote = writeField(current, 'zhaoMain.depth', depth, 'ZHAO_DEPTH_1')
    current = wrote.state
    events.push(...wrote.events)
  }

  const stomped =
    actionId === 'A7-WITHDRAW' &&
    stateAtTurnStart.hanMain.noRetreat &&
    state.morale <= 20
  // `据险` is handled by `formationHoldsLine` (it can still hold with intel);
  // only the charge and the backwater stampede force the line to break.
  const forced = charge || stomped
  const held = !forced && current.morale >= 25 && formationHoldsLine(current)
  // R7 `A7-WITHDRAW` already paid one `主 -1` when the line was stomped by
  // no-retreat or `据险`; do not charge the same loss twice in the AI step.
  const withdrawPaidMainLoss =
    actionId === 'A7-WITHDRAW' &&
    ((stateAtTurnStart.hanMain.noRetreat && state.morale <= 20) ||
      stateAtTurnStart.hanMain.formation === '据险')

  const wroteLine = writeField(
    current,
    'hanMain.lineHeld',
    held,
    held ? 'LINE_HELD_TRUE' : 'LINE_HELD_FALSE',
  )
  current = wroteLine.state
  events.push(...wroteLine.events)

  // Not fixed: the engagement loss doubles (T4 §2.4). CHARGE already paid it.
  if (!held && !charge) {
    const doubled = updateState(current, { morale: current.morale - 6 }, 'ZHAO_ENGAGE')
    current = doubled.state
    events.push(...doubled.events)
  }

  if (held) {
    const attrition = updateState(
      current,
      { zhaoMain: { strength: current.zhaoMain.strength - 1 } },
      'ZHAO_ATTRITION',
    )
    current = attrition.state
    events.push(...attrition.events)
  } else if (!withdrawPaidMainLoss) {
    const loss = updateState(
      current,
      { hanMain: { strength: current.hanMain.strength - 1 } },
      'ZHAO_NOT_FIXED',
    )
    current = loss.state
    events.push(...loss.events)
  }

  return { state: current, events }
}

function resolveTurnEight(state: GameState, actionId: ActionId): PatchResult {
  let current = state
  const events: Event[] = []

  if (current.zhaoSortie !== 'none' && actionId === 'A8-BURN') {
    const note = appendNote(current, 'ZHAO_TURN_EARLY')
    current = note.state
    events.push(...note.events)
  }

  if (actionId === 'A8-WAIT-ALL') {
    const depth = Math.min(2, current.zhaoMain.depth + 1)
    const wrote = writeField(current, 'zhaoMain.depth', depth, 'ZHAO_DEEPER')
    current = wrote.state
    events.push(...wrote.events)
  }

  if (actionId === 'A8-COMMIT-NOW' && current.zhaoMain.depth === 0) {
    const note = appendNote(current, 'ZHAO_FAST_RESCUE')
    current = note.state
    events.push(...note.events)
  }

  if (current.zhaoMain.engaged && current.hanMain.lineHeld) {
    const attrition = updateState(
      current,
      { zhaoMain: { strength: current.zhaoMain.strength - 1 } },
      'ZHAO_ATTRITION',
    )
    current = attrition.state
    events.push(...attrition.events)
  }

  return { state: current, events }
}

function resolveTurnNine(state: GameState): PatchResult {
  if (state.siegeBranch) {
    return appendNote(state, 'ZHAO_NIGHT_RAID')
  }

  let current = state
  const events: Event[] = []

  if (current.zhaoMain.engaged && current.hanMain.lineHeld) {
    const attrition = updateState(
      current,
      { zhaoMain: { strength: current.zhaoMain.strength - 1 } },
      'ZHAO_ATTRITION',
    )
    current = attrition.state
    events.push(...attrition.events)
  }

  return { state: current, events }
}

function resolveTurnTen(state: GameState): PatchResult {
  if (state.zhaoCamp.flag === 'none') return { state, events: [] }
  return appendNote(state, 'ZHAO_FLAGS_SEEN', state.zhaoCamp.flag)
}
