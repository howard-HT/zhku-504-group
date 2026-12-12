/**
 * T10 state machine: initial state, immutable writes, event log and turn
 * skeleton.
 *
 * Scope (T10):
 * - `createInitialState` exactly matches T2 §10 + T4 §9.1 defaults.
 * - Immutable write helpers (`writeField`, `updateState`) emit one `Event`
 *   per changed field and clamp numeric ranges in the write layer.
 * - `beginTurn`, `endTurn`, `advanceTurn` own the maintenance step
 *   (`supply -2`, `-1` when `supplyLineSecured`) and the phase migration.
 * - R12 write protection: once `turnIndex === 12`, only `reportAttribution`,
 *   `score` and `log` may change.
 *
 * Out of scope (T12): the 43 action effects, Zhao AI, `battleOutcome`,
 * `checkHardFail`, `resolveCamp`, scoring. `endTurn` does not fake any of
 * them; it only performs maintenance and turn advancement.
 *
 * This module is pure: no DOM, React, Electron, time or randomness.
 */
import { appendEvent, assertReasonKey, createEvent, ENGINE_REASON_KEYS } from './events'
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
  type Attribution,
  type BattleOutcome,
  type Event,
  type FailureCode,
  type FlagCap,
  type GamePhase,
  type GameState,
  type HanCavalryState,
  type HanMainState,
  type IntelSource,
  type IntelTag,
  type ResolutionResult,
  type ReasonKey,
  type ScoreState,
  type StateValue,
  type ZhaoCampState,
  type ZhaoMainState,
  type ZhaoSortie,
} from './types'

/** Result of a pure state transition: the new state plus exactly its events. */
export interface PatchResult {
  readonly state: GameState
  readonly events: readonly Event[]
}

export type StateWriteCode =
  | 'invalid-field'
  | 'invalid-value'
  | 'invalid-reason-key'
  | 'r12-protected'
  | 'immutable-outcome'
  | 'immutable-attribution'
  | 'invariant'

/** Typed failure for contract violations; tests assert on `code`. */
export class StateWriteError extends Error {
  readonly code: StateWriteCode

  constructor(code: StateWriteCode, message: string) {
    super(message)
    this.name = 'StateWriteError'
    this.code = code
  }
}

export type NestedGroup = 'hanMain' | 'hanCavalry' | 'zhaoMain' | 'zhaoCamp'

/** Scalar (non-array, non-score) field paths accepted by `writeField`. */
export type ScalarFieldPath =
  | 'turnIndex'
  | 'phase'
  | 'supply'
  | 'morale'
  | 'intel'
  | 'zhaoConfidence'
  | 'zhaoAlert'
  | 'zhaoSortie'
  | 'gateScore'
  | 'supplyLineSecured'
  | 'hanShowedWeakness'
  | 'hanHiddenBanner'
  | 'arriveEarly'
  | 'siegeBranch'
  | 'failureLocked'
  | 'battleOutcome'
  | 'reportAttribution'
  | 'earlyEnd'
  | 'columnMoving'
  | 'flagCap'
  | 'zhaoTurnedEarly'
  | 'splitRaid'
  | 'granaryBurned'
  | 'hanMain.zone'
  | 'hanMain.strength'
  | 'hanMain.formation'
  | 'hanMain.noRetreat'
  | 'hanMain.engaged'
  | 'hanMain.lineHeld'
  | 'hanCavalry.zone'
  | 'hanCavalry.strength'
  | 'hanCavalry.hidden'
  | 'hanCavalry.committed'
  | 'hanCavalry.status'
  | 'zhaoMain.zone'
  | 'zhaoMain.strength'
  | 'zhaoMain.depth'
  | 'zhaoMain.committed'
  | 'zhaoMain.engaged'
  | 'zhaoMain.routed'
  | 'zhaoMain.escaped'
  | 'zhaoMain.cutOff'
  | 'zhaoCamp.guard'
  | 'zhaoCamp.captured'
  | 'zhaoCamp.retaken'
  | 'zhaoCamp.flag'

/**
 * Patch accepted by `updateState`.
 *
 * Nested groups are partial updates, so callers can change `zhaoCamp.flag`
 * without resending the whole camp. `version` and `log` are intentionally not
 * writable: the version is fixed and the log only grows through `appendEvent`.
 */
export interface StatePatch {
  readonly turnIndex?: number
  readonly phase?: GamePhase
  readonly supply?: number
  readonly morale?: number
  readonly intel?: number
  readonly zhaoConfidence?: number
  readonly zhaoAlert?: number
  readonly zhaoSortie?: ZhaoSortie | null
  readonly gateScore?: number | null
  readonly supplyLineSecured?: boolean
  readonly hanShowedWeakness?: boolean
  readonly hanHiddenBanner?: boolean
  readonly arriveEarly?: boolean
  readonly siegeBranch?: boolean
  readonly failureLocked?: FailureCode | null
  readonly battleOutcome?: BattleOutcome | null
  readonly reportAttribution?: Attribution | null
  readonly earlyEnd?: boolean
  readonly columnMoving?: boolean
  readonly flagCap?: FlagCap
  readonly zhaoTurnedEarly?: boolean
  readonly splitRaid?: boolean
  readonly granaryBurned?: boolean
  readonly hanMain?: Partial<HanMainState>
  readonly hanCavalry?: Partial<HanCavalryState>
  readonly zhaoMain?: Partial<ZhaoMainState>
  readonly zhaoCamp?: Partial<ZhaoCampState>
  readonly intelSources?: readonly IntelSource[]
  readonly intelTags?: readonly IntelTag[]
  readonly score?: ScoreState | null
}

const SCALAR_PATCH_ORDER: readonly ScalarFieldPath[] = [
  'turnIndex',
  'phase',
  'supply',
  'morale',
  'intel',
  'zhaoConfidence',
  'zhaoAlert',
  'zhaoSortie',
  'gateScore',
  'supplyLineSecured',
  'hanShowedWeakness',
  'hanHiddenBanner',
  'arriveEarly',
  'siegeBranch',
  'failureLocked',
  'battleOutcome',
  'reportAttribution',
  'earlyEnd',
  'columnMoving',
  'flagCap',
  'zhaoTurnedEarly',
  'splitRaid',
  'granaryBurned',
]

const GROUP_LEAF_ORDER: Readonly<Record<NestedGroup, readonly string[]>> = {
  hanMain: ['zone', 'strength', 'formation', 'noRetreat', 'engaged', 'lineHeld'],
  hanCavalry: ['zone', 'strength', 'hidden', 'committed', 'status'],
  zhaoMain: [
    'zone',
    'strength',
    'depth',
    'committed',
    'engaged',
    'routed',
    'escaped',
    'cutOff',
  ],
  zhaoCamp: ['guard', 'captured', 'retaken', 'flag'],
}

const GROUP_KEYS: readonly NestedGroup[] = ['hanMain', 'hanCavalry', 'zhaoMain', 'zhaoCamp']

const SCALAR_FIELD_PATHS: ReadonlySet<string> = new Set([
  ...SCALAR_PATCH_ORDER,
  ...GROUP_KEYS.flatMap((group) =>
    GROUP_LEAF_ORDER[group].map((leaf) => `${group}.${leaf}`),
  ),
])

const TOP_LEVEL_PATCH_KEYS: ReadonlySet<string> = new Set([
  ...SCALAR_PATCH_ORDER,
  ...GROUP_KEYS,
  'intelSources',
  'intelTags',
  'score',
])

/** R12 is attribution-only; T12 scores in the same window (T2 §10). */
const R12_WRITABLE_FIELDS: ReadonlySet<string> = new Set(['reportAttribution', 'score'])

/** Exact T2 §10 + T4 §9.1 defaults. A fresh object every call. */
export function createInitialState(): GameState {
  const initial: GameState = {
    version: GAME_STATE_VERSION,
    turnIndex: 1,
    phase: 'brief',
    supply: 60,
    morale: 55,
    intel: 0,
    intelSources: [],
    intelTags: [],
    zhaoConfidence: 40,
    zhaoAlert: 0,
    zhaoSortie: null,
    gateScore: null,
    hanMain: {
      zone: 'approach',
      strength: 3,
      formation: null,
      noRetreat: false,
      engaged: false,
      lineHeld: false,
    },
    hanCavalry: {
      zone: 'hills',
      strength: 3,
      hidden: true,
      committed: false,
      status: 'intact',
    },
    zhaoMain: {
      zone: 'camp',
      strength: 6,
      depth: 0,
      committed: false,
      engaged: false,
      routed: false,
      escaped: false,
      cutOff: false,
    },
    zhaoCamp: {
      guard: 3,
      captured: false,
      retaken: false,
      flag: 'none',
    },
    supplyLineSecured: false,
    hanShowedWeakness: false,
    hanHiddenBanner: false,
    arriveEarly: false,
    siegeBranch: false,
    failureLocked: null,
    battleOutcome: null,
    reportAttribution: null,
    earlyEnd: false,
    columnMoving: false,
    flagCap: 'none',
    zhaoTurnedEarly: false,
    splitRaid: false,
    granaryBurned: false,
    score: null,
    log: [],
  }

  assertStateInvariants(initial)
  return initial
}

/**
 * Write one scalar field immutably (clamped to its contract range) and append
 * exactly one event. Unchanged values produce no event.
 *
 * Multi-field updates should use `updateState`, which validates structural
 * invariants once after the whole patch; a single-field write validates
 * immediately.
 */
export function writeField(
  state: GameState,
  field: ScalarFieldPath,
  nextValue: StateValue,
  reasonKey: ReasonKey,
): PatchResult {
  return writeFieldInternal(state, field, nextValue, reasonKey, true)
}

/**
 * Apply a patch immutably. Field order is fixed (see `SCALAR_PATCH_ORDER` and
 * `GROUP_LEAF_ORDER`) so the same patch always emits the same event sequence.
 * Structural invariants are checked once after every field is written.
 */
export function updateState(
  state: GameState,
  patch: StatePatch,
  reasonKey: ReasonKey,
): PatchResult {
  assertReasonKey(reasonKey)

  for (const key of Object.keys(patch)) {
    if (!TOP_LEVEL_PATCH_KEYS.has(key)) {
      throw new StateWriteError('invalid-field', `unknown patch field: ${key}`)
    }
  }

  let next = state
  const events: Event[] = []
  const absorb = (result: PatchResult): void => {
    next = result.state
    events.push(...result.events)
  }

  for (const path of SCALAR_PATCH_ORDER) {
    const rawValue = readPatchScalar(patch, path)
    if (rawValue === undefined) continue
    absorb(writeFieldInternal(next, path, rawValue, reasonKey, false))
  }

  for (const group of GROUP_KEYS) {
    const groupPatch = readPatchGroup(patch, group)
    if (groupPatch === undefined) continue
    for (const key of Object.keys(groupPatch)) {
      if (!GROUP_LEAF_ORDER[group].includes(key)) {
        throw new StateWriteError('invalid-field', `unknown ${group} field: ${key}`)
      }
    }
    for (const leaf of GROUP_LEAF_ORDER[group]) {
      const rawValue = groupPatch[leaf]
      if (rawValue === undefined) continue
      absorb(
        writeFieldInternal(
          next,
          `${group}.${leaf}` as ScalarFieldPath,
          rawValue as StateValue,
          reasonKey,
          false,
        ),
      )
    }
  }

  if (patch.intelSources !== undefined) {
    absorb(writeIntelArray(next, 'intelSources', patch.intelSources, reasonKey))
  }
  if (patch.intelTags !== undefined) {
    absorb(writeIntelArray(next, 'intelTags', patch.intelTags, reasonKey))
  }
  if (patch.score !== undefined) {
    absorb(writeScore(next, patch.score, reasonKey))
  }

  assertStateInvariants(next)
  return { state: next, events }
}

function writeFieldInternal(
  state: GameState,
  field: ScalarFieldPath,
  rawValue: StateValue,
  reasonKey: ReasonKey,
  checkInvariants: boolean,
): PatchResult {
  assertReasonKey(reasonKey)
  assertWritable(state, field)

  const value = normalizeScalar(field, rawValue)

  if (field === 'battleOutcome' && state.battleOutcome !== null) {
    throw new StateWriteError(
      'immutable-outcome',
      'battleOutcome may only be written once (T2 §10 constraint 1)',
    )
  }
  if (field === 'reportAttribution' && state.reportAttribution !== null) {
    throw new StateWriteError(
      'immutable-attribution',
      'reportAttribution may only be written once (T2 §10 constraint 2)',
    )
  }

  const oldValue = readScalar(state, field)
  if (Object.is(oldValue, value)) {
    if (checkInvariants) assertStateInvariants(state)
    return { state, events: [] }
  }

  const nextState = setScalar(state, field, value)
  const event = createEvent(state, field, oldValue, value, reasonKey)
  const stateWithLog = appendEvent(nextState, event)

  if (checkInvariants) assertStateInvariants(stateWithLog)
  return { state: stateWithLog, events: [event] }
}

/** Start a turn's decision phase. R12 is already in `attribution`. */
export function beginTurn(state: GameState): PatchResult {
  if (state.turnIndex >= TOTAL_TURNS) return { state, events: [] }
  if (state.phase !== 'brief') return { state, events: [] }
  return writeField(state, 'phase', 'decision', ENGINE_REASON_KEYS.TURN_BEGIN)
}

/**
 * Advance to the next turn without maintenance. Entering R12 sets the phase to
 * `attribution`; every other turn starts in `brief`. R12 never advances.
 */
export function advanceTurn(state: GameState): PatchResult {
  if (state.turnIndex >= TOTAL_TURNS) return { state, events: [] }

  const nextTurn = state.turnIndex + 1
  const nextPhase: GamePhase = nextTurn === TOTAL_TURNS ? 'attribution' : 'brief'
  const phaseResult = writeField(state, 'phase', nextPhase, ENGINE_REASON_KEYS.TURN_ADVANCE)
  const turnResult = writeField(
    phaseResult.state,
    'turnIndex',
    nextTurn,
    ENGINE_REASON_KEYS.TURN_ADVANCE,
  )

  return {
    state: turnResult.state,
    events: [...phaseResult.events, ...turnResult.events],
  }
}

/**
 * T10 end-of-turn step: maintenance then advance (T2 §3.1 step 5).
 *
 * No hard-failure or battle-outcome checks live here; T12 owns them. At R12
 * the game is final, so maintenance and advancement are both skipped.
 */
export function endTurn(state: GameState): ResolutionResult {
  if (state.turnIndex >= TOTAL_TURNS) return { state, events: [] }

  const upkeep = state.supplyLineSecured ? 1 : 2
  const maintenance = writeField(
    state,
    'supply',
    clampInt(state.supply - upkeep, 'supply', 0, 100),
    ENGINE_REASON_KEYS.MAINTENANCE,
  )
  const advanced = advanceTurn(maintenance.state)

  return {
    state: advanced.state,
    events: [...maintenance.events, ...advanced.events],
  }
}

/**
 * T2/T7 invariants. Called by every multi-field patch, `saveGame` and
 * `loadGame`; a violation is a contract error, never a silent repair.
 */
export function assertStateInvariants(state: GameState): void {
  if (state.version !== GAME_STATE_VERSION) {
    throw new StateWriteError('invariant', `unsupported version: ${String(state.version)}`)
  }
  if (!Number.isInteger(state.turnIndex) || state.turnIndex < 1 || state.turnIndex > TOTAL_TURNS) {
    throw new StateWriteError('invariant', `turnIndex out of range: ${String(state.turnIndex)}`)
  }
  if (!PHASES.includes(state.phase)) {
    throw new StateWriteError('invariant', `invalid phase: ${String(state.phase)}`)
  }

  assertRange(state.supply, 'supply', 0, 100)
  assertRange(state.morale, 'morale', 0, 100)
  assertRange(state.intel, 'intel', 0, 2)
  assertRange(state.zhaoConfidence, 'zhaoConfidence', 0, 100)
  assertRange(state.zhaoAlert, 'zhaoAlert', 0, 2)
  assertRange(state.hanMain.strength, 'hanMain.strength', 0, 3)
  assertRange(state.hanCavalry.strength, 'hanCavalry.strength', 0, 3)
  assertRange(state.zhaoMain.strength, 'zhaoMain.strength', 0, 6)
  assertRange(state.zhaoMain.depth, 'zhaoMain.depth', 0, 2)
  assertRange(state.zhaoCamp.guard, 'zhaoCamp.guard', 0, 3)

  // T2 §2.3 rule 4: a flag requires a captured camp.
  if (state.zhaoCamp.flag !== 'none' && !state.zhaoCamp.captured) {
    throw new StateWriteError('invariant', 'zhaoCamp.flag requires zhaoCamp.captured')
  }
  // T5 §8.5: routed/escaped only exists after engagement.
  if ((state.zhaoMain.routed || state.zhaoMain.escaped) && !state.zhaoMain.engaged) {
    throw new StateWriteError('invariant', 'zhaoMain.routed/escaped requires zhaoMain.engaged')
  }
  // T5 §8.5: the cavalry is only in the camp after being committed.
  if (state.hanCavalry.zone === 'camp' && !state.hanCavalry.committed) {
    throw new StateWriteError('invariant', 'hanCavalry.zone=camp requires committed=true')
  }
  // T5 §8.5: a holding Zhao army does not engage in R7-R10.
  if (
    state.zhaoSortie === 'none' &&
    state.turnIndex >= 7 &&
    state.turnIndex <= 10 &&
    state.hanMain.engaged
  ) {
    throw new StateWriteError('invariant', 'sortie=none must not engage hanMain in R7-R10')
  }
}

function assertWritable(state: GameState, field: string): void {
  if (state.turnIndex !== TOTAL_TURNS) return
  if (R12_WRITABLE_FIELDS.has(field)) return
  throw new StateWriteError(
    'r12-protected',
    `R12 only allows reportAttribution/score/log; refused write to ${field}`,
  )
}

function readPatchScalar(patch: StatePatch, path: ScalarFieldPath): StateValue | undefined {
  const record = patch as unknown as Record<string, unknown>
  const dot = path.indexOf('.')
  if (dot === -1) {
    const value = record[path]
    return value === undefined ? undefined : (value as StateValue)
  }

  const group = path.slice(0, dot)
  const leaf = path.slice(dot + 1)
  const groupPatch = record[group]
  if (groupPatch === undefined) return undefined
  if (typeof groupPatch !== 'object' || groupPatch === null) {
    throw new StateWriteError('invalid-value', `${group} patch must be an object`)
  }
  const value = (groupPatch as Record<string, unknown>)[leaf]
  return value === undefined ? undefined : (value as StateValue)
}

function readPatchGroup(
  patch: StatePatch,
  group: NestedGroup,
): Record<string, unknown> | undefined {
  const value = (patch as unknown as Record<string, unknown>)[group]
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null) {
    throw new StateWriteError('invalid-value', `${group} patch must be an object`)
  }
  return value as Record<string, unknown>
}

function readScalar(state: GameState, path: ScalarFieldPath): StateValue {
  if (!SCALAR_FIELD_PATHS.has(path)) {
    throw new StateWriteError('invalid-field', `not a scalar field: ${path}`)
  }
  const record = state as unknown as Record<string, unknown>
  const dot = path.indexOf('.')
  if (dot === -1) return record[path] as StateValue

  const group = path.slice(0, dot)
  const leaf = path.slice(dot + 1)
  const groupState = record[group] as Record<string, StateValue>
  return groupState[leaf]
}

function setScalar(state: GameState, path: ScalarFieldPath, value: StateValue): GameState {
  const dot = path.indexOf('.')
  if (dot === -1) {
    return { ...state, [path]: value } as GameState
  }

  const group = path.slice(0, dot) as NestedGroup
  const leaf = path.slice(dot + 1)
  const groups = state as unknown as Record<NestedGroup, Record<string, StateValue>>
  return {
    ...state,
    [group]: { ...groups[group], [leaf]: value },
  } as GameState
}

function normalizeScalar(path: ScalarFieldPath, value: StateValue): StateValue {
  switch (path) {
    case 'turnIndex': {
      const turn = requireInteger(value, path)
      if (turn < 1 || turn > TOTAL_TURNS) {
        throw new StateWriteError('invalid-value', `turnIndex out of range: ${turn}`)
      }
      return turn
    }
    case 'phase':
      return requireEnum(value, path, PHASES)
    case 'supply':
    case 'morale':
      return clampInt(requireInteger(value, path), path, 0, 100)
    case 'intel':
      return clampInt(requireInteger(value, path), path, 0, 2)
    case 'zhaoConfidence':
      return clampInt(requireInteger(value, path), path, 0, 100)
    case 'zhaoAlert':
      return clampInt(requireInteger(value, path), path, 0, 2)
    case 'zhaoSortie':
      return value === null ? null : requireEnum(value, path, ZHAO_SORTIES)
    case 'gateScore':
      return value === null ? null : requireInteger(value, path)
    case 'supplyLineSecured':
    case 'hanShowedWeakness':
    case 'hanHiddenBanner':
    case 'arriveEarly':
    case 'siegeBranch':
    case 'earlyEnd':
    case 'columnMoving':
    case 'zhaoTurnedEarly':
    case 'splitRaid':
    case 'granaryBurned':
      return requireBoolean(value, path)
    case 'failureLocked':
      return value === null ? null : requireEnum(value, path, FAILURE_CODES)
    case 'battleOutcome':
      return value === null ? null : requireEnum(value, path, BATTLE_OUTCOMES)
    case 'reportAttribution':
      return value === null ? null : requireEnum(value, path, ATTRIBUTIONS)
    case 'flagCap':
      return requireEnum(value, path, FLAG_CAPS)
    case 'hanMain.zone':
      return requireEnum(value, path, HAN_MAIN_ZONES)
    case 'hanMain.strength':
      return clampInt(requireInteger(value, path), path, 0, 3)
    case 'hanMain.formation':
      return value === null ? null : requireEnum(value, path, FORMATIONS)
    case 'hanMain.noRetreat':
    case 'hanMain.engaged':
    case 'hanMain.lineHeld':
      return requireBoolean(value, path)
    case 'hanCavalry.zone':
      return requireEnum(value, path, CAVALRY_ZONES)
    case 'hanCavalry.strength':
      return clampInt(requireInteger(value, path), path, 0, 3)
    case 'hanCavalry.hidden':
    case 'hanCavalry.committed':
      return requireBoolean(value, path)
    case 'hanCavalry.status':
      return requireEnum(value, path, CAVALRY_STATUSES)
    case 'zhaoMain.zone':
      return requireEnum(value, path, ZHAO_MAIN_ZONES)
    case 'zhaoMain.strength':
      return clampInt(requireInteger(value, path), path, 0, 6)
    case 'zhaoMain.depth':
      return clampInt(requireInteger(value, path), path, 0, 2)
    case 'zhaoMain.committed':
    case 'zhaoMain.engaged':
    case 'zhaoMain.routed':
    case 'zhaoMain.escaped':
    case 'zhaoMain.cutOff':
      return requireBoolean(value, path)
    case 'zhaoCamp.guard':
      return clampInt(requireInteger(value, path), path, 0, 3)
    case 'zhaoCamp.captured':
    case 'zhaoCamp.retaken':
      return requireBoolean(value, path)
    case 'zhaoCamp.flag':
      return requireEnum(value, path, CAMP_FLAGS)
    default: {
      const exhaustive: never = path
      throw new StateWriteError('invalid-field', `unhandled field: ${String(exhaustive)}`)
    }
  }
}

function writeIntelArray(
  state: GameState,
  field: 'intelSources' | 'intelTags',
  nextValues: readonly IntelSource[] | readonly IntelTag[],
  reasonKey: ReasonKey,
): PatchResult {
  assertWritable(state, field)

  const allowed: readonly string[] = field === 'intelSources' ? INTEL_SOURCES : INTEL_TAGS
  for (const value of nextValues) {
    if (!allowed.includes(value)) {
      throw new StateWriteError('invalid-value', `invalid ${field} entry: ${String(value)}`)
    }
  }

  const oldValues: readonly string[] = state[field]
  if (sameStrings(oldValues, nextValues)) return { state, events: [] }

  const nextState = { ...state, [field]: [...nextValues] } as GameState
  // Arrays are not part of `StateValue`; record the deterministic projection.
  const event = createEvent(
    state,
    field,
    oldValues.join('|'),
    nextValues.join('|'),
    reasonKey,
  )
  return { state: appendEvent(nextState, event), events: [event] }
}

function writeScore(state: GameState, score: ScoreState | null, reasonKey: ReasonKey): PatchResult {
  assertWritable(state, 'score')
  if (score !== null) validateScore(score)
  if (scoresEqual(state.score, score)) return { state, events: [] }

  const nextState: GameState = {
    ...state,
    score: score === null ? null : { ...score },
  }
  const event = createEvent(
    state,
    'score',
    scoreToEventValue(state.score),
    scoreToEventValue(score),
    reasonKey,
  )
  return { state: appendEvent(nextState, event), events: [event] }
}

function validateScore(score: ScoreState): void {
  for (const key of ['prepare', 'cost', 'attribution', 'total'] as const) {
    const value = score[key]
    if (!Number.isInteger(value)) {
      throw new StateWriteError('invalid-value', `score.${key} must be an integer`)
    }
  }
  if (!GRADES.includes(score.grade)) {
    throw new StateWriteError('invalid-value', `invalid score.grade: ${String(score.grade)}`)
  }
}

function scoreToEventValue(score: ScoreState | null): StateValue {
  if (score === null) return null
  return JSON.stringify({
    prepare: score.prepare,
    cost: score.cost,
    attribution: score.attribution,
    total: score.total,
    grade: score.grade,
  })
}

function scoresEqual(left: ScoreState | null, right: ScoreState | null): boolean {
  if (left === null || right === null) return left === right
  return (
    left.prepare === right.prepare &&
    left.cost === right.cost &&
    left.attribution === right.attribution &&
    left.total === right.total &&
    left.grade === right.grade
  )
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

function requireInteger(value: StateValue, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new StateWriteError('invalid-value', `${field} must be an integer`)
  }
  return value
}

function clampInt(value: number, field: string, min: number, max: number): number {
  if (!Number.isInteger(value)) {
    throw new StateWriteError('invalid-value', `${field} must be an integer`)
  }
  return Math.min(max, Math.max(min, value))
}

function requireBoolean(value: StateValue, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new StateWriteError('invalid-value', `${field} must be a boolean`)
  }
  return value
}

function requireEnum<T extends string>(
  value: StateValue,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new StateWriteError('invalid-value', `${field} has an invalid value: ${String(value)}`)
  }
  return value as T
}

function assertRange(value: number, field: string, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new StateWriteError(
      'invariant',
      `${field} out of range [${min}, ${max}]: ${String(value)}`,
    )
  }
}
