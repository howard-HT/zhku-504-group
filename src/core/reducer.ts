/**
 * T12 reducer: one action = five ordered steps (T4 §0 rule 1).
 *
 *   1. turn-start starvation (`supply < 20` from the previous turn)
 *   2. action settlement (`actions.ts`, incl. camp and R11 outcome)
 *   3. Zhao AI reaction (`zhao-ai.ts`)
 *   4. siege upkeep (when applicable) and maintenance `-2/-1`
 *   5. hard-failure check (with the prospective next turn index) and
 *      `turnIndex + 1`
 *
 * R12 is attribution-only: it writes `reportAttribution` and `score` and never
 * advances. T10's R12 write protection stays in force.
 *
 * Pure: no DOM, React, Electron, randomness or time.
 */
import { availableActionIds, isActionAvailable, resolveActionEffects } from './actions'
import { scoreRun } from './score'
import { advanceTurn, endTurn, updateState, writeField } from './state'
import { checkHardFail } from './outcome'
import { resolveZhaoAI } from './zhao-ai'
import {
  ACTION_IDS,
  TOTAL_TURNS,
  type Action,
  type ActionId,
  type Event,
  type GameState,
  type ResolutionResult,
} from './types'

export type ApplyActionCode =
  | 'unknown-action'
  | 'turn-mismatch'
  | 'game-ended'
  | 'action-unavailable'
  | 'attribution-only-r12'
  | 'attribution-before-r12'
  | 'attribution-already-recorded'
  | 'attribution-no-outcome'

/** Typed failure for invalid player actions. */
export class ApplyActionError extends Error {
  readonly code: ApplyActionCode

  constructor(code: ApplyActionCode, message: string) {
    super(message)
    this.name = 'ApplyActionError'
    this.code = code
  }
}

/** Camp/pursuit actions pay an extra starvation morale hit (T2 §1.1). */
const EXERTION_ACTIONS: ReadonlySet<ActionId> = new Set<ActionId>([
  'A6-STORM',
  'A9-FLAGTOWER',
  'A9-GATE',
  'A9-FIRE',
  'A10-STORM',
  'S-STORM',
  'A11-PURSUE',
])

const NIGHT_ACTIONS: ReadonlySet<ActionId> = new Set<ActionId>([
  'S-NIGHT-SAVE',
  'S-NIGHT-IGNORE',
  'S-NIGHT-TRAP',
])

function noop(state: GameState): ResolutionResult {
  return { state, events: [] }
}

/** Starvation onset: pay `-3` morale (`-5` for camp/pursuit) at turn start. */
function applyStarvation(state: GameState, action: Action): ResolutionResult {
  if (state.turnIndex >= TOTAL_TURNS) return noop(state)
  if (state.supply >= 20) return noop(state)

  const extra = EXERTION_ACTIONS.has(action.id) ? 2 : 0
  const result = updateState(
    state,
    { morale: state.morale - 3 - extra },
    'MOD_STARVATION',
  )
  return { state: result.state, events: result.events }
}

/**
 * Siege-branch supply raid: `-3` per turn (T2 §4), immune when the line is
 * secured. R9's night raid already carries its own grain loss (T4 §3 rule 14),
 * so it is exempt; every other siege turn — including R11 after a successful
 * `S-STORM` — pays it.
 */
function applySiegeRaid(state: GameState, action: Action): ResolutionResult {
  if (!state.siegeBranch) return noop(state)
  // The branch opens at R7; R6 only resolves the gate.
  if (state.turnIndex < 7) return noop(state)
  if (NIGHT_ACTIONS.has(action.id)) return noop(state)
  if (state.supplyLineSecured) return noop(state)

  const result = updateState(state, { supply: state.supply - 3 }, 'MOD_SIEGE_RAID')
  return { state: result.state, events: result.events }
}

function applyMaintenance(state: GameState): ResolutionResult {
  const upkeep = state.supplyLineSecured ? 1 : 2
  const result = updateState(
    state,
    { supply: state.supply - upkeep },
    'MOD_MAINTENANCE',
  )
  return { state: result.state, events: result.events }
}

/** Jump from an early failure to R12 attribution (no empty R11 round). */
function enterAttribution(state: GameState): ResolutionResult {
  let current = state
  const events: Event[] = []

  if (current.phase !== 'attribution') {
    const phase = writeField(current, 'phase', 'attribution', 'MOD_TURN_ADVANCE')
    current = phase.state
    events.push(...phase.events)
  }
  if (current.turnIndex !== TOTAL_TURNS) {
    const turn = writeField(current, 'turnIndex', TOTAL_TURNS, 'MOD_TURN_ADVANCE')
    current = turn.state
    events.push(...turn.events)
  }

  return { state: current, events }
}

/**
 * Lock a hard failure and (once) its `battleOutcome='defeat'`, then flag
 * `earlyEnd`. All writes happen before the jump to R12 so T10's R12
 * protection is never bypassed.
 */
function lockFailure(state: GameState, failure: Exclude<ReturnType<typeof checkHardFail>, null>): ResolutionResult {
  let current = state
  const events: Event[] = []

  const locked = updateState(current, { failureLocked: failure }, 'MOD_FAILURE_LOCKED')
  current = locked.state
  events.push(...locked.events)

  if (current.battleOutcome === null) {
    const outcome = writeField(current, 'battleOutcome', 'defeat', 'BATTLE_OUTCOME')
    current = outcome.state
    events.push(...outcome.events)
  }

  const early = writeField(current, 'earlyEnd', true, 'MOD_EARLY_END')
  current = early.state
  events.push(...early.events)

  return { state: current, events }
}

/**
 * Steps 4-5. `checkHardFail` is evaluated with `turnIndex + 1`, so the R10
 * camp deadline reads exactly `turnIndex > 10` without advancing the counter
 * first (T4 §3 rule 3e, T2 §13.7).
 */
function finishTurn(state: GameState, action: Action): ResolutionResult {
  const isFinalTurn = state.turnIndex === TOTAL_TURNS - 1

  const raided = applySiegeRaid(state, action)
  const maintained = applyMaintenance(raided.state)
  const events: Event[] = [...raided.events, ...maintained.events]

  // R11 already wrote `battleOutcome`; maintenance only prepares R12, so the
  // result is never re-judged after the fact.
  if (isFinalTurn) {
    const advanced = advanceTurn(maintained.state)
    return {
      state: advanced.state,
      events: [...events, ...advanced.events],
    }
  }

  const failure = checkHardFail(maintained.state, maintained.state.turnIndex + 1)
  if (failure !== null) {
    const locked = lockFailure(maintained.state, failure)
    const attributed = enterAttribution(locked.state)
    return {
      state: attributed.state,
      events: [...events, ...locked.events, ...attributed.events],
    }
  }

  const advanced = advanceTurn(maintained.state)
  return { state: advanced.state, events: [...events, ...advanced.events] }
}

/**
 * Resolve exactly one player action.
 *
 * @throws {ApplyActionError} on an unknown, unavailable, mis-timed or repeated
 * attribution action. Never silently no-ops a rejected decision.
 */
export function applyAction(state: GameState, action: Action): ResolutionResult {
  if (!ACTION_IDS.includes(action.id)) {
    throw new ApplyActionError('unknown-action', `unknown action id: ${String(action.id)}`)
  }
  if (action.turnIndex !== state.turnIndex) {
    throw new ApplyActionError(
      'turn-mismatch',
      `action for turn ${action.turnIndex} applied to turn ${state.turnIndex}`,
    )
  }
  if (state.phase === 'ended') {
    throw new ApplyActionError('game-ended', 'the game has already ended')
  }

  const isAttributionAction = action.id.startsWith('A12-')

  if (state.turnIndex === TOTAL_TURNS) {
    if (!isAttributionAction) {
      throw new ApplyActionError(
        'attribution-only-r12',
        `R12 only accepts A12-* attribution actions; got ${action.id}`,
      )
    }
    if (state.battleOutcome === null) {
      throw new ApplyActionError(
        'attribution-no-outcome',
        'R12 attribution requires a resolved battleOutcome',
      )
    }
    if (state.reportAttribution !== null) {
      throw new ApplyActionError(
        'attribution-already-recorded',
        'reportAttribution may only be written once',
      )
    }
    if (!isActionAvailable(state, action.id)) {
      throw new ApplyActionError(
        'action-unavailable',
        `${action.id} is not available in the current state`,
      )
    }

    const attributed = resolveActionEffects(state, action)
    const score = scoreRun(attributed.state)
    const scored = updateState(attributed.state, { score }, 'ATTR_SCORED')
    return {
      state: scored.state,
      events: [...attributed.events, ...scored.events],
    }
  }

  if (isAttributionAction) {
    throw new ApplyActionError(
      'attribution-before-r12',
      `${action.id} is only available in R12 (current turn ${state.turnIndex})`,
    )
  }

  if (!isActionAvailable(state, action.id)) {
    throw new ApplyActionError(
      'action-unavailable',
      `${action.id} is not available in the current state`,
    )
  }

  const starved = applyStarvation(state, action)
  const settled = resolveActionEffects(starved.state, action)
  const ai = resolveZhaoAI(settled.state, state, action)
  const finished = finishTurn(ai.state, action)

  return {
    state: finished.state,
    events: [...starved.events, ...settled.events, ...ai.events, ...finished.events],
  }
}

/** Convenience for UI/tests: current legal actions in table order. */
export function legalActions(state: GameState): ActionId[] {
  return availableActionIds(state)
}

/** T10's maintenance/advance helper, kept for non-action flows (save tests). */
export { endTurn }

/** T12 action settlement, re-exported for the T10 reducer API surface. */
export { resolveActionEffects }
