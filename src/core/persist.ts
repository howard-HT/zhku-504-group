/**
 * T10 persistence: versioned `localStorage` save/load/reset.
 *
 * Contract (T7 §7):
 * - key carries the schema version: `beishui.save.v1`;
 * - payload is plain JSON (`{ version, savedAt, state }`), never executable;
 * - loading validates every field and enum; a damaged or mismatched save
 *   returns a typed error instead of throwing or silently repairing data;
 * - `clearSave` only removes the save key; callers reset with
 *   `createInitialState()`.
 *
 * The storage engine is injectable so this module stays Node-testable. Only
 * the default resolver touches `window.localStorage`; core game logic never
 * imports DOM.
 */
import { assertStateInvariants } from './state'
import {
  ATTRIBUTIONS,
  BATTLE_OUTCOMES,
  CAMP_FLAGS,
  CAVALRY_STATUSES,
  CAVALRY_ZONES,
  FAILURE_CODES,
  FLAG_CAPS,
  FORMATIONS,
  GAME_STATE_VERSION,
  GRADES,
  HAN_MAIN_ZONES,
  INTEL_SOURCES,
  INTEL_TAGS,
  PHASES,
  TOTAL_TURNS,
  ZHAO_MAIN_ZONES,
  ZHAO_SORTIES,
  type Event,
  type GameState,
  type ScoreState,
} from './types'

export const SAVE_STORAGE_KEY = 'beishui.save.v1'
export const AUTOSAVE_STORAGE_KEY = 'beishui.autosave.v1'

/** Minimal storage surface; `localStorage` and test doubles satisfy it. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Persisted envelope. `savedAt` is display-only and never used in rules. */
export interface SaveEnvelope {
  readonly version: typeof GAME_STATE_VERSION
  readonly savedAt: string
  readonly state: GameState
}

export type PersistErrorCode =
  | 'storage-unavailable'
  | 'no-save'
  | 'invalid-json'
  | 'invalid-shape'
  | 'version-mismatch'
  | 'invalid-state'
  | 'write-failed'

export interface PersistError {
  readonly code: PersistErrorCode
  readonly message: string
}

export type SaveResult =
  | { readonly ok: true; readonly savedAt: string }
  | { readonly ok: false; readonly error: PersistError }

export type LoadResult =
  | { readonly ok: true; readonly state: GameState; readonly savedAt: string }
  | { readonly ok: false; readonly error: PersistError }

/** Save the complete state. Returns a typed error on any storage failure. */
export function saveGame(state: GameState, storage?: KeyValueStorage): SaveResult {
  return saveToKey(SAVE_STORAGE_KEY, state, storage)
}

/** Auto-save the current turn state to a dedicated slot separate from manual save. */
export function saveAutoGame(state: GameState, storage?: KeyValueStorage): SaveResult {
  return saveToKey(AUTOSAVE_STORAGE_KEY, state, storage)
}

function saveToKey(
  key: string,
  state: GameState,
  storage?: KeyValueStorage,
): SaveResult {
  const target = resolveStorage(storage)
  if (!target) {
    return failSave('storage-unavailable', 'no localStorage available in this environment')
  }

  try {
    assertStateInvariants(state)
  } catch (error) {
    return failSave('invalid-state', messageOf(error))
  }

  const savedAt = new Date().toISOString()
  const envelope: SaveEnvelope = {
    version: GAME_STATE_VERSION,
    savedAt,
    state,
  }

  let payload: string
  try {
    payload = JSON.stringify(envelope)
  } catch (error) {
    return failSave('invalid-state', `state is not JSON serialisable: ${messageOf(error)}`)
  }

  try {
    target.setItem(key, payload)
  } catch (error) {
    return failSave('write-failed', `could not write save: ${messageOf(error)}`)
  }

  return { ok: true, savedAt }
}

/** Load and validate a save. Never throws for damaged/missing data. */
export function loadGame(storage?: KeyValueStorage): LoadResult {
  return loadFromKey(SAVE_STORAGE_KEY, storage)
}

/** Load and validate the auto-save slot. */
export function loadAutoGame(storage?: KeyValueStorage): LoadResult {
  return loadFromKey(AUTOSAVE_STORAGE_KEY, storage)
}

/** Whether a manual save entry currently exists in storage. */
export function hasSavedGame(storage?: KeyValueStorage): boolean {
  const target = resolveStorage(storage)
  if (!target) return false
  try {
    return target.getItem(SAVE_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

function loadFromKey(key: string, storage?: KeyValueStorage): LoadResult {
  const target = resolveStorage(storage)
  if (!target) {
    return failLoad('storage-unavailable', 'no localStorage available in this environment')
  }

  let raw: string | null
  try {
    raw = target.getItem(key)
  } catch (error) {
    return failLoad('storage-unavailable', `could not read save: ${messageOf(error)}`)
  }

  if (raw === null) {
    return failLoad('no-save', `no save under ${key}`)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return failLoad('invalid-json', 'save is not valid JSON')
  }

  if (!isRecord(parsed)) {
    return failLoad('invalid-shape', 'save root must be an object')
  }

  if (!Number.isInteger(parsed.version)) {
    return failLoad('invalid-shape', 'save version must be an integer')
  }
  if (parsed.version !== GAME_STATE_VERSION) {
    return failLoad(
      'version-mismatch',
      `save version ${String(parsed.version)} is not supported (expected ${GAME_STATE_VERSION})`,
    )
  }

  const savedAt = parsed.savedAt
  if (typeof savedAt !== 'string' || savedAt.length === 0 || Number.isNaN(Date.parse(savedAt))) {
    return failLoad('invalid-shape', 'save timestamp is missing or not a valid date')
  }

  const stateRaw = parsed.state
  if (!isRecord(stateRaw)) {
    return failLoad('invalid-shape', 'save.state must be an object')
  }

  if (!Number.isInteger(stateRaw.version)) {
    return failLoad('invalid-shape', 'save.state.version must be an integer')
  }
  if (stateRaw.version !== GAME_STATE_VERSION) {
    return failLoad(
      'version-mismatch',
      `state version ${String(stateRaw.version)} is not supported (expected ${GAME_STATE_VERSION})`,
    )
  }

  let state: GameState
  try {
    state = parseGameState(stateRaw)
    assertStateInvariants(state)
  } catch (error) {
    return failLoad('invalid-shape', messageOf(error))
  }

  return { ok: true, state, savedAt }
}

/** Remove the save key. Best effort: a missing/unavailable store is ignored. */
export function clearSave(storage?: KeyValueStorage): void {
  clearKey(SAVE_STORAGE_KEY, storage)
}

/** Remove the auto-save key. Best effort. */
export function clearAutoSave(storage?: KeyValueStorage): void {
  clearKey(AUTOSAVE_STORAGE_KEY, storage)
}

function clearKey(key: string, storage?: KeyValueStorage): void {
  const target = resolveStorage(storage)
  if (!target) return
  try {
    target.removeItem(key)
  } catch {
    // Resetting must not crash the app; UI can still recreate initial state.
  }
}

function resolveStorage(storage?: KeyValueStorage): KeyValueStorage | null {
  if (storage) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function failSave(code: PersistErrorCode, message: string): SaveResult {
  return { ok: false, error: { code, message } }
}

function failLoad(code: PersistErrorCode, message: string): LoadResult {
  return { ok: false, error: { code, message } }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

class SaveParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SaveParseError'
  }
}

function parseGameState(raw: Record<string, unknown>): GameState {
  const hanMain = asRecord(raw.hanMain, 'hanMain')
  const hanCavalry = asRecord(raw.hanCavalry, 'hanCavalry')
  const zhaoMain = asRecord(raw.zhaoMain, 'zhaoMain')
  const zhaoCamp = asRecord(raw.zhaoCamp, 'zhaoCamp')

  return {
    version: GAME_STATE_VERSION,
    turnIndex: asInt(raw.turnIndex, 'turnIndex', 1, TOTAL_TURNS),
    phase: asEnum(raw.phase, 'phase', PHASES),
    supply: asInt(raw.supply, 'supply', 0, 100),
    morale: asInt(raw.morale, 'morale', 0, 100),
    intel: asInt(raw.intel, 'intel', 0, 2) as 0 | 1 | 2,
    intelSources: asEnumArray(raw.intelSources, 'intelSources', INTEL_SOURCES),
    intelTags: asEnumArray(raw.intelTags, 'intelTags', INTEL_TAGS),
    zhaoConfidence: asInt(raw.zhaoConfidence, 'zhaoConfidence', 0, 100),
    zhaoAlert: asInt(raw.zhaoAlert, 'zhaoAlert', 0, 2) as 0 | 1 | 2,
    zhaoSortie: asNullableEnum(raw.zhaoSortie, 'zhaoSortie', ZHAO_SORTIES),
    gateScore: asNullableInt(raw.gateScore, 'gateScore'),
    hanMain: {
      zone: asEnum(hanMain.zone, 'hanMain.zone', HAN_MAIN_ZONES),
      strength: asInt(hanMain.strength, 'hanMain.strength', 0, 3),
      formation: asNullableEnum(hanMain.formation, 'hanMain.formation', FORMATIONS),
      noRetreat: asBoolean(hanMain.noRetreat, 'hanMain.noRetreat'),
      engaged: asBoolean(hanMain.engaged, 'hanMain.engaged'),
      lineHeld: asBoolean(hanMain.lineHeld, 'hanMain.lineHeld'),
    },
    hanCavalry: {
      zone: asEnum(hanCavalry.zone, 'hanCavalry.zone', CAVALRY_ZONES),
      strength: asInt(hanCavalry.strength, 'hanCavalry.strength', 0, 3),
      hidden: asBoolean(hanCavalry.hidden, 'hanCavalry.hidden'),
      committed: asBoolean(hanCavalry.committed, 'hanCavalry.committed'),
      status: asEnum(hanCavalry.status, 'hanCavalry.status', CAVALRY_STATUSES),
    },
    zhaoMain: {
      zone: asEnum(zhaoMain.zone, 'zhaoMain.zone', ZHAO_MAIN_ZONES),
      strength: asInt(zhaoMain.strength, 'zhaoMain.strength', 0, 6),
      depth: asInt(zhaoMain.depth, 'zhaoMain.depth', 0, 2) as 0 | 1 | 2,
      committed: asBoolean(zhaoMain.committed, 'zhaoMain.committed'),
      engaged: asBoolean(zhaoMain.engaged, 'zhaoMain.engaged'),
      routed: asBoolean(zhaoMain.routed, 'zhaoMain.routed'),
      escaped: asBoolean(zhaoMain.escaped, 'zhaoMain.escaped'),
      cutOff: asBoolean(zhaoMain.cutOff, 'zhaoMain.cutOff'),
    },
    zhaoCamp: {
      guard: asInt(zhaoCamp.guard, 'zhaoCamp.guard', 0, 3),
      captured: asBoolean(zhaoCamp.captured, 'zhaoCamp.captured'),
      retaken: asBoolean(zhaoCamp.retaken, 'zhaoCamp.retaken'),
      flag: asEnum(zhaoCamp.flag, 'zhaoCamp.flag', CAMP_FLAGS),
    },
    supplyLineSecured: asBoolean(raw.supplyLineSecured, 'supplyLineSecured'),
    hanShowedWeakness: asBoolean(raw.hanShowedWeakness, 'hanShowedWeakness'),
    hanHiddenBanner: asBoolean(raw.hanHiddenBanner, 'hanHiddenBanner'),
    arriveEarly: asBoolean(raw.arriveEarly, 'arriveEarly'),
    siegeBranch: asBoolean(raw.siegeBranch, 'siegeBranch'),
    failureLocked: asNullableEnum(raw.failureLocked, 'failureLocked', FAILURE_CODES),
    battleOutcome: asNullableEnum(raw.battleOutcome, 'battleOutcome', BATTLE_OUTCOMES),
    reportAttribution: asNullableEnum(
      raw.reportAttribution,
      'reportAttribution',
      ATTRIBUTIONS,
    ),
    earlyEnd: asBoolean(raw.earlyEnd, 'earlyEnd'),
    columnMoving: asBoolean(raw.columnMoving, 'columnMoving'),
    flagCap: asEnum(raw.flagCap, 'flagCap', FLAG_CAPS),
    zhaoTurnedEarly: asBoolean(raw.zhaoTurnedEarly, 'zhaoTurnedEarly'),
    splitRaid: asBoolean(raw.splitRaid, 'splitRaid'),
    granaryBurned: asBoolean(raw.granaryBurned, 'granaryBurned'),
    score: parseScore(raw.score),
    log: parseLog(raw.log),
  }
}

function parseScore(raw: unknown): ScoreState | null {
  if (raw === null) return null
  const record = asRecord(raw, 'score')
  return {
    prepare: asInt(record.prepare, 'score.prepare', 0, Number.MAX_SAFE_INTEGER),
    cost: asInt(record.cost, 'score.cost', 0, Number.MAX_SAFE_INTEGER),
    attribution: asInt(record.attribution, 'score.attribution', 0, Number.MAX_SAFE_INTEGER),
    total: asInt(record.total, 'score.total', 0, Number.MAX_SAFE_INTEGER),
    grade: asEnum(record.grade, 'score.grade', GRADES),
  }
}

function parseLog(raw: unknown): readonly Event[] {
  if (!Array.isArray(raw)) failParse('log must be an array')
  const entries = raw as readonly unknown[]
  return entries.map((entry, index) => parseEvent(entry, index))
}

function parseEvent(raw: unknown, index: number): Event {
  const record = asRecord(raw, `log[${index}]`)
  return {
    turnIndex: asInt(record.turnIndex, `log[${index}].turnIndex`, 1, TOTAL_TURNS),
    phase: asEnum(record.phase, `log[${index}].phase`, PHASES),
    field: asNonEmptyString(record.field, `log[${index}].field`),
    oldValue: asEventValue(record.oldValue, `log[${index}].oldValue`),
    newValue: asEventValue(record.newValue, `log[${index}].newValue`),
    reasonKey: asNonEmptyString(record.reasonKey, `log[${index}].reasonKey`),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) failParse(`${field} must be an object`)
  return value
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') failParse(`${field} must be a boolean`)
  return value
}

function asInt(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    failParse(`${field} must be an integer`)
  }
  if (value < min || value > max) {
    failParse(`${field} out of range [${min}, ${max}]: ${value}`)
  }
  return value
}

function asNullableInt(value: unknown, field: string): number | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    failParse(`${field} must be an integer or null`)
  }
  return value
}

function asEnum<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    failParse(`${field} has an invalid value: ${String(value)}`)
  }
  return value as T
}

function asNullableEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T | null {
  if (value === null) return null
  return asEnum(value, field, allowed)
}

function asEnumArray<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): readonly T[] {
  if (!Array.isArray(value)) failParse(`${field} must be an array`)
  const entries = value as readonly unknown[]
  return entries.map((entry, index) => asEnum(entry, `${field}[${index}]`, allowed))
}

function asNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    failParse(`${field} must be a non-empty string`)
  }
  return value
}

function asEventValue(value: unknown, field: string): string | number | boolean | null {
  if (value === null) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  failParse(`${field} must be a primitive event value`)
}

function failParse(message: string): never {
  throw new SaveParseError(message)
}
