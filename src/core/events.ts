/**
 * T10 event log helpers.
 *
 * The log is append-only. Every `GameState` field change is recorded as one
 * `Event` carrying the field path, the old/new primitive value and a
 * `reasonKey` (T2 §10 constraint 3). A write without a reason key is a
 * contract violation and is rejected here.
 *
 * This module is pure and has no DOM/React/Electron dependency.
 */
import type { Event, GamePhase, GameState, ReasonKey, StateValue } from './types'

/**
 * Reason keys produced by the T10 state machine itself.
 *
 * T4 §9.4 owns the action/AI namespaces (`ACT_*`, `ZHAO_*`, `CAMP_*`, ...);
 * T10 only needs the generic turn/maintenance keys. `ReasonKey` is a plain
 * string so T12 can add its keys without changing this union.
 */
export const ENGINE_REASON_KEYS = {
  /** brief -> decision phase transition. */
  TURN_BEGIN: 'MOD_TURN_BEGIN',
  /** End-of-turn supply upkeep (supply -2, or -1 when the line is secured). */
  MAINTENANCE: 'MOD_MAINTENANCE',
  /** turnIndex + 1 and the matching phase transition. */
  TURN_ADVANCE: 'MOD_TURN_ADVANCE',
  /** R12 attribution write; T12 scores separately. */
  ATTRIBUTION: 'ATTR_RECORDED',
} as const

export type EngineReasonKey = (typeof ENGINE_REASON_KEYS)[keyof typeof ENGINE_REASON_KEYS]

export function assertReasonKey(reasonKey: ReasonKey): void {
  if (typeof reasonKey !== 'string' || reasonKey.trim().length === 0) {
    throw new Error('reasonKey is required for every state write')
  }
}

/**
 * Build one log entry. `phase` defaults to the phase the write started in;
 * callers only override it for synthetic entries.
 */
export function createEvent(
  state: GameState,
  field: string,
  oldValue: StateValue,
  newValue: StateValue,
  reasonKey: ReasonKey,
  phase: GamePhase = state.phase,
): Event {
  if (typeof field !== 'string' || field.length === 0) {
    throw new Error('event field must be a non-empty field path')
  }
  assertReasonKey(reasonKey)
  return {
    turnIndex: state.turnIndex,
    phase,
    field,
    oldValue,
    newValue,
    reasonKey,
  }
}

/** Append one event without touching the previous log (immutable). */
export function appendEvent(state: GameState, event: Event): GameState {
  assertReasonKey(event.reasonKey)
  if (typeof event.field !== 'string' || event.field.length === 0) {
    throw new Error('event field must be a non-empty field path')
  }
  return { ...state, log: [...state.log, event] }
}

/** Append several events in order, preserving the incoming sequence. */
export function appendEvents(state: GameState, events: readonly Event[]): GameState {
  return events.reduce<GameState>((next, event) => appendEvent(next, event), state)
}

/**
 * Synthetic log-only field used for `reasonKey` markers that do not change a
 * saved field (T4 §9.3/§9.4: `probeTier`, `CAMP_PRECHECK_FAILED`,
 * `ZHAO_NO_CHASE`, `ATTR_CONTRADICTION`, ...).
 */
export const LOG_NOTE_FIELD = 'note'

/**
 * Append one log-only observation. Notes never modify `GameState` beyond
 * `log`, so they are legal in R12's attribution window as well.
 */
export function appendNote(
  state: GameState,
  reasonKey: ReasonKey,
  detail: StateValue = null,
): { readonly state: GameState; readonly events: readonly Event[] } {
  const event = createEvent(state, LOG_NOTE_FIELD, null, detail, reasonKey)
  return { state: appendEvent(state, event), events: [event] }
}
