import { GAME_STATE_VERSION, TOTAL_TURNS, type ActionDefinition } from '../core/types'
import { ACTIONS } from './actions'

/**
 * T7 placeholder scenario metadata only.
 *
 * No 12-turn prose, no quotes and no balance numbers live here. T8 (A) fills
 * `turnContent` after G2; T12 (C) fills `actionTable` from T4 (static ids and
 * reason keys only).
 */
export interface ScenarioMeta {
  readonly id: string
  readonly schemaVersion: number
  readonly totalTurns: number
}

/** Re-exported so existing scenario consumers keep one source of truth. */
export { TOTAL_TURNS }

export const scenarioMeta: ScenarioMeta = Object.freeze({
  id: 'beishui-zhiqian',
  schemaVersion: GAME_STATE_VERSION,
  totalTurns: TOTAL_TURNS,
})

/** Intentionally empty; T8 owns the 12-turn text payload. */
export const turnContent: readonly unknown[] = Object.freeze([])

/** T12 static table (T4 §1). Availability/effects live in `core/actions.ts`. */
export const actionTable: readonly ActionDefinition[] = Object.freeze(
  ACTIONS.map(({ id, reasonKey }) => ({ id, reasonKey })),
)
