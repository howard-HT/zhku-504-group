/**
 * T7 core type contract.
 *
 * Source of truth for fields, enums and defaults:
 * - `docs/design/state-model.md` §10 (GameState schema)
 * - `docs/design/action-ai-table.md` §9 (schema addendum: stored fields,
 *   derived values, log-only keys)
 * - `docs/design/map-units.md` §8 (zone ids, derived views, invariants)
 *
 * This module is types plus two frozen enumerations only. It contains no
 * resolution, AI, scoring or UI logic. Every field marked "stored" is part of
 * `GameState`; anything derived (`probe`, `campReserve`, `campStatus`,
 * `bankDepth`, `demoralized`) must be computed by a pure function and never
 * saved.
 */

export const GAME_STATE_VERSION = 1 as const

export type GameStateVersion = typeof GAME_STATE_VERSION

/** Fixed MVP length (T0/T2 §4): R1-R12, no "turn 13". */
export const TOTAL_TURNS = 12 as const

export type TotalTurns = typeof TOTAL_TURNS

/** `docs/design/state-model.md` §10 `phase`. */
export type GamePhase = 'brief' | 'decision' | 'resolve' | 'attribution' | 'ended'

/** Zone ids from T5 §8.1. `hills` replaces the old T2 default `rear`. */
export type Zone = 'approach' | 'pass' | 'bank' | 'hills' | 'camp'

export type HanMainZone = Extract<Zone, 'approach' | 'pass' | 'bank'>
export type CavalryZone = Extract<Zone, 'hills' | 'camp'>
export type ZhaoMainZone = Extract<Zone, 'camp' | 'bank'>

/** Locked in R4; `半背水` is displayed as "半背水阵" by UI, stored as here. */
export type Formation = '背水' | '据险' | '半背水'

export type IntelSource = 'scout' | 'intercept' | 'bribe'
export type IntelTag = 'reject' | 'camp' | 'flag' | 'route'

export type ZhaoSortie = 'none' | 'partial' | 'full'
export type CavalryStatus = 'intact' | 'spent' | 'destroyed'
export type CampFlag = 'none' | 'partial' | 'full'
export type FlagCap = 'none' | 'partial'

/** `failureLocked` in T2 §2.2 / §10. */
export type FailureCode = 'supply' | 'rout' | 'cavalry' | 'camp' | 'siege'

/** Written once at the end of R11 or by a hard failure. */
export type BattleOutcome = 'historical' | 'pyrrhic' | 'defeat'

/** Written once in R12; never changes the battle result. */
export type Attribution = 'backwater' | 'cavalry' | 'foresight'

export type Grade = '甲' | '乙' | '丙' | '丁' | ''

/** Single source of truth for runtime enum validation across state & persist. */
export const PHASES: readonly GamePhase[] = ['brief', 'decision', 'resolve', 'attribution', 'ended']
export const HAN_MAIN_ZONES: readonly HanMainZone[] = ['approach', 'pass', 'bank']
export const CAVALRY_ZONES: readonly CavalryZone[] = ['hills', 'camp']
export const ZHAO_MAIN_ZONES: readonly ZhaoMainZone[] = ['camp', 'bank']
export const FORMATIONS: readonly Formation[] = ['背水', '据险', '半背水']
export const CAVALRY_STATUSES: readonly CavalryStatus[] = ['intact', 'spent', 'destroyed']
export const CAMP_FLAGS: readonly CampFlag[] = ['none', 'partial', 'full']
export const FLAG_CAPS: readonly FlagCap[] = ['none', 'partial']
export const ZHAO_SORTIES: readonly ZhaoSortie[] = ['none', 'partial', 'full']
export const FAILURE_CODES: readonly FailureCode[] = ['supply', 'rout', 'cavalry', 'camp', 'siege']
export const BATTLE_OUTCOMES: readonly BattleOutcome[] = ['historical', 'pyrrhic', 'defeat']
export const ATTRIBUTIONS: readonly Attribution[] = ['backwater', 'cavalry', 'foresight']
export const GRADES: readonly Grade[] = ['甲', '乙', '丙', '丁', '']
export const INTEL_SOURCES: readonly IntelSource[] = ['scout', 'intercept', 'bribe']
export const INTEL_TAGS: readonly IntelTag[] = ['reject', 'camp', 'flag', 'route']

/** Primitive values recorded by one event log entry. */
export type StateValue = number | string | boolean | null

/**
 * Log reason key (T2 §10 constraint 3).
 *
 * T4 §9.4 defines the ACT_/MOD_/ZHAO_/INTEL_/CAMP_/CAVALRY_/LINE_/BATTLE_/
 * SIEGE_/ATTR_ namespaces and T12 should keep using them for rule effects.
 * It stays a plain string because T2/T4 do not enumerate generic
 * maintenance/turn-advance keys yet; tightening it early would block T10.
 */
export type ReasonKey = string

/**
 * One append-only log entry. Every state write must emit one event with the
 * field path, old/new value and a reason key (T2 §10 constraint 3).
 */
export interface Event {
  readonly turnIndex: number
  readonly phase: GamePhase
  readonly field: string
  readonly oldValue: StateValue
  readonly newValue: StateValue
  readonly reasonKey: ReasonKey
}

export interface HanMainState {
  readonly zone: HanMainZone
  readonly strength: number
  readonly formation: Formation | null
  readonly noRetreat: boolean
  readonly engaged: boolean
  readonly lineHeld: boolean
}

export interface HanCavalryState {
  readonly zone: CavalryZone
  readonly strength: number
  readonly hidden: boolean
  readonly committed: boolean
  readonly status: CavalryStatus
}

export interface ZhaoMainState {
  readonly zone: ZhaoMainZone
  readonly strength: number
  /** 0 near wall / 1 middle / 2 waterline. Written only in R6-R8. */
  readonly depth: 0 | 1 | 2
  readonly committed: boolean
  readonly engaged: boolean
  readonly routed: boolean
  readonly escaped: boolean
  readonly cutOff: boolean
}

export interface ZhaoCampState {
  readonly guard: number
  readonly captured: boolean
  readonly retaken: boolean
  readonly flag: CampFlag
}

/** Review-only score; never part of victory resolution (T2 §8). */
export interface ScoreState {
  readonly prepare: number
  readonly cost: number
  readonly attribution: number
  readonly total: number
  readonly grade: Grade
}

/**
 * Complete persisted game state (T2 §10).
 *
 * The object is treated as immutable: every reducer returns a new GameState
 * and appends to `log`; no field is mutated in place.
 */
export interface GameState {
  readonly version: GameStateVersion
  readonly turnIndex: number
  readonly phase: GamePhase
  readonly supply: number
  readonly morale: number
  readonly intel: 0 | 1 | 2
  readonly intelSources: readonly IntelSource[]
  readonly intelTags: readonly IntelTag[]
  readonly zhaoConfidence: number
  readonly zhaoAlert: 0 | 1 | 2
  readonly zhaoSortie: ZhaoSortie | null
  readonly gateScore: number | null
  readonly hanMain: HanMainState
  readonly hanCavalry: HanCavalryState
  readonly zhaoMain: ZhaoMainState
  readonly zhaoCamp: ZhaoCampState
  readonly supplyLineSecured: boolean
  readonly hanShowedWeakness: boolean
  readonly hanHiddenBanner: boolean
  readonly arriveEarly: boolean
  readonly siegeBranch: boolean
  readonly failureLocked: FailureCode | null
  readonly battleOutcome: BattleOutcome | null
  readonly reportAttribution: Attribution | null
  readonly earlyEnd: boolean
  readonly columnMoving: boolean
  readonly flagCap: FlagCap
  readonly zhaoTurnedEarly: boolean
  readonly splitRaid: boolean
  readonly granaryBurned: boolean
  readonly score: ScoreState | null
  readonly log: readonly Event[]
}

/** All action ids from T4 §1, plus the two single-action collapse rows. */
export const ACTION_IDS = [
  'A1-MARCH',
  'A1-SCOUT',
  'A1-FEINT',
  'A2-INTERCEPT',
  'A2-BRIBE',
  'A2-NOSCOUT',
  'A3-RUSH',
  'A3-STEADY',
  'A3-SPLIT',
  'A4-BACKWATER',
  'A4-TERRAIN',
  'A4-HALF',
  'A5-WEAKNESS',
  'A5-PROVOKE',
  'A5-HIDEBANNER',
  'A6-STORM',
  'A6-WAIT',
  'A6-FEIGN',
  'A7-WITHDRAW',
  'A7-HOLD',
  'A7-CHARGE',
  'A8-COMMIT-NOW',
  'A8-WAIT-ALL',
  'A8-BURN',
  'A9-FLAGTOWER',
  'A9-GATE',
  'A9-FIRE',
  'A10-FLAG-ALL',
  'A10-FLAG-PART',
  'A10-CALL',
  'A10-STORM',
  'A11-PINCER',
  'A11-GAP',
  'A11-PURSUE',
  'A12-BACKWATER',
  'A12-CAVALRY',
  'A12-FORESIGHT',
  'S-HOLD',
  'S-BURN',
  'S-STORM',
  'S-NIGHT-SAVE',
  'S-NIGHT-IGNORE',
  'S-NIGHT-TRAP',
] as const

export type ActionId = (typeof ACTION_IDS)[number]

/** One player decision. Exactly one action is resolved per turn. */
export interface Action {
  readonly id: ActionId
  readonly turnIndex: number
}

/**
 * Static metadata only. Availability predicates and numeric effects belong to
 * T12's action table, not to this contract module.
 */
export interface ActionDefinition {
  readonly id: ActionId
  readonly reasonKey: ReasonKey
}

/** Pure reducer result: a new state plus the events it produced. */
export interface ResolutionResult {
  readonly state: GameState
  readonly events: readonly Event[]
}

export type TurnReducer = (state: GameState, action: Action) => ResolutionResult

/**
 * Read-only projection for UI/D (T5 §8.3). Derived values never enter
 * `GameState` and must never be written back.
 *
 * Mapping: captured/retaken are camp flags; uncommitted means
 * `zhaoSortie === null`; empty/partial/siege map to full/partial/none.
 */
export type CampStatus =
  | 'captured'
  | 'retaken'
  | 'uncommitted'
  | 'empty'
  | 'partial'
  | 'siege'

export interface DerivedView {
  readonly campStatus: CampStatus
  /** `full` -> 0, `partial` -> 2, `none`/undecided -> 0. */
  readonly campReserve: 0 | 2
  readonly bankDepth: 0 | 1 | 2
}
