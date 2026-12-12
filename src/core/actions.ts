/**
 * T12 action rules (T4 §1): availability predicates and deterministic effects.
 *
 * Every effect is a pure function of `(state, action)` and writes through
 * `updateState`/`writeField` so each change produces one event with a
 * namespaced `reasonKey`. Camp attacks delegate to `camp.ts`; R11 and R12
 * delegate to `outcome.ts`. No UI, no randomness, no time dependency.
 */
import { actionDefinition, ACTION_DEFINITIONS } from '../data/actions'
import { appendNote } from './events'
import { applyCavalryDamage, campAttackForAction, resolveCamp } from './camp'
import { resolveAttribution, resolveR11 } from './outcome'
import { updateState, type PatchResult } from './state'
import type {
  Action,
  ActionId,
  Event,
  GameState,
  IntelSource,
  IntelTag,
} from './types'

const TAG_ORDER: readonly IntelTag[] = ['reject', 'camp', 'flag', 'route']

function addSource(sources: readonly IntelSource[], source: IntelSource): IntelSource[] {
  return sources.includes(source) ? [...sources] : [...sources, source]
}

function addTags(tags: readonly IntelTag[], adds: readonly IntelTag[]): IntelTag[] {
  const merged = new Set<IntelTag>([...tags, ...adds])
  return TAG_ORDER.filter((tag) => merged.has(tag))
}

function intelOf(sources: readonly IntelSource[]): 0 | 1 | 2 {
  return Math.min(2, sources.length) as 0 | 1 | 2
}

/** Run several patches in order, collecting their events. */
function seq(state: GameState, steps: ReadonlyArray<(s: GameState) => PatchResult>): PatchResult {
  let current = state
  const events: Event[] = []
  for (const step of steps) {
    const result = step(current)
    current = result.state
    events.push(...result.events)
  }
  return { state: current, events }
}

/** Append a log-only marker without touching saved fields. */
function withNote(result: PatchResult, reasonKey: string, detail: string | number | null = null): PatchResult {
  const note = appendNote(result.state, reasonKey, detail)
  return { state: note.state, events: [...result.events, ...note.events] }
}

export type UnavailableReason =
  | 'unknown-action'
  | 'wrong-turn'
  | 'siege-branch-locked'
  | 'siege-branch-no-retreat'
  | 'siege-branch-no-charge'
  | 'not-in-siege-branch'
  | 'no-formation'
  | 'morale-below-30'
  | 'alert-maxed'
  | 'cavalry-not-intact'
  | 'cavalry-already-committed'
  | 'cavalry-not-committed'
  | 'cavalry-empty'
  | 'cavalry-below-2'
  | 'feigned-in-r6'
  | 'camp-already-captured'
  | 'camp-not-captured'
  | 'zhao-not-engaged'
  | 'flag-capped'
  | 'zhao-turned-early'
  | 'intel-below-2'
  | 'line-not-held'
  | 'main-below-2'
  | 'outcome-not-resolved'
  | 'guard-already-damaged'

export type ActionAvailability =
  | { readonly available: true }
  | { readonly available: false; readonly reason: UnavailableReason }

const AVAILABLE: ActionAvailability = { available: true }
function blocked(reason: UnavailableReason): ActionAvailability {
  return { available: false, reason }
}

/**
 * Single source of truth for action availability and its structured reason.
 * Pure predicate; never mutates state.
 */
export function evaluateActionAvailability(
  state: GameState,
  actionId: ActionId,
): ActionAvailability {
  const definition = ACTION_DEFINITIONS.get(actionId)
  if (definition === undefined) return blocked('unknown-action')
  if (!definition.turns.includes(state.turnIndex)) return blocked('wrong-turn')

  switch (actionId) {
    case 'A5-WEAKNESS':
      return state.hanMain.formation !== null ? AVAILABLE : blocked('no-formation')

    case 'A6-FEIGN':
      if (state.hanMain.formation === null) return blocked('no-formation')
      if (state.morale < 30) return blocked('morale-below-30')
      return AVAILABLE

    case 'A5-PROVOKE':
      return state.zhaoAlert < 2 ? AVAILABLE : blocked('alert-maxed')

    case 'A6-STORM':
      if (state.hanCavalry.status !== 'intact') return blocked('cavalry-not-intact')
      if (state.hanCavalry.strength < 1) return blocked('cavalry-empty')
      return AVAILABLE

    case 'A8-COMMIT-NOW':
    case 'A8-WAIT-ALL':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (state.hanCavalry.committed) return blocked('cavalry-already-committed')
      if (state.hanCavalry.status !== 'intact') return blocked('cavalry-not-intact')
      if (state.hanCavalry.strength < 1) return blocked('cavalry-empty')
      return AVAILABLE

    case 'A7-WITHDRAW':
    case 'A7-HOLD':
      return state.siegeBranch ? blocked('siege-branch-no-retreat') : AVAILABLE

    case 'A7-CHARGE':
      if (state.siegeBranch) return blocked('siege-branch-no-charge')
      if (resolvedActionAtTurn(state, 'A6-FEIGN', 6)) return blocked('feigned-in-r6')
      if (state.morale < 30) return blocked('morale-below-30')
      return AVAILABLE

    case 'A8-BURN':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (state.hanCavalry.strength < 2) return blocked('cavalry-below-2')
      return AVAILABLE

    case 'A9-FLAGTOWER':
    case 'A9-GATE':
    case 'A9-FIRE':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (state.zhaoCamp.captured) return blocked('camp-already-captured')
      if (!state.hanCavalry.committed) return blocked('cavalry-not-committed')
      if (state.hanCavalry.strength < 1) return blocked('cavalry-empty')
      if (!state.zhaoMain.engaged) return blocked('zhao-not-engaged')
      return AVAILABLE

    case 'A10-FLAG-ALL':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (!state.zhaoCamp.captured) return blocked('camp-not-captured')
      if (state.flagCap === 'partial') return blocked('flag-capped')
      if (state.zhaoTurnedEarly) return blocked('zhao-turned-early')
      return AVAILABLE

    case 'A10-FLAG-PART':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (!state.zhaoCamp.captured) return blocked('camp-not-captured')
      return AVAILABLE

    case 'A10-CALL':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (!state.zhaoCamp.captured) return blocked('camp-not-captured')
      if (state.intel < 2) return blocked('intel-below-2')
      if (state.zhaoTurnedEarly) return blocked('zhao-turned-early')
      return AVAILABLE

    case 'A10-STORM':
      if (state.siegeBranch) return blocked('siege-branch-locked')
      if (state.zhaoCamp.captured) return blocked('camp-already-captured')
      return AVAILABLE

    case 'A11-PINCER':
      if (!state.zhaoCamp.captured) return blocked('camp-not-captured')
      if (!state.hanMain.lineHeld) return blocked('line-not-held')
      if (state.hanMain.strength < 2) return blocked('main-below-2')
      if (state.hanCavalry.strength < 1) return blocked('cavalry-empty')
      return AVAILABLE

    case 'A11-GAP':
      return state.zhaoCamp.captured ? AVAILABLE : blocked('camp-not-captured')

    case 'A11-PURSUE':
      if (!state.zhaoCamp.captured) return blocked('camp-not-captured')
      if (state.morale < 30) return blocked('morale-below-30')
      return AVAILABLE

    case 'A12-BACKWATER':
    case 'A12-CAVALRY':
    case 'A12-FORESIGHT':
      return state.battleOutcome !== null ? AVAILABLE : blocked('outcome-not-resolved')

    case 'S-HOLD':
    case 'S-NIGHT-SAVE':
    case 'S-NIGHT-IGNORE':
    case 'S-NIGHT-TRAP':
      return state.siegeBranch ? AVAILABLE : blocked('not-in-siege-branch')

    case 'S-BURN':
      if (!state.siegeBranch) return blocked('not-in-siege-branch')
      if (state.hanCavalry.strength < 2) return blocked('cavalry-below-2')
      if (state.zhaoCamp.guard !== 3) return blocked('guard-already-damaged')
      return AVAILABLE

    case 'S-STORM':
      if (!state.siegeBranch) return blocked('not-in-siege-branch')
      if (state.hanMain.strength < 2) return blocked('main-below-2')
      return AVAILABLE

    default:
      return AVAILABLE
  }
}

/**
 * Whether the action's turn table and its T4 state predicates both hold.
 * Predicates are pure and never mutate the state.
 */
export function isActionAvailable(state: GameState, actionId: ActionId): boolean {
  return evaluateActionAvailability(state, actionId).available
}

/** All actions currently offered, in T4 table order. */
export function availableActionIds(state: GameState): ActionId[] {
  const ids: ActionId[] = []
  for (const definition of ACTION_DEFINITIONS.values()) {
    if (isActionAvailable(state, definition.id)) ids.push(definition.id)
  }
  return ids.sort((left, right) => {
    const order = actionOrder(left) - actionOrder(right)
    return order !== 0 ? order : left.localeCompare(right)
  })
}

const ACTION_ORDER: ReadonlyMap<ActionId, number> = new Map(
  [...ACTION_DEFINITIONS.keys()].map((id, index) => [id, index]),
)

function actionOrder(id: ActionId): number {
  return ACTION_ORDER.get(id) ?? Number.MAX_SAFE_INTEGER
}

/**
 * True when this action already produced its settlement events at `turn`.
 * Used for the R7 `A7-CHARGE` "R6 must not be A6-FEIGN" precondition, which
 * has no dedicated stored field.
 */
export function resolvedActionAtTurn(
  state: GameState,
  actionId: ActionId,
  turn: number,
): boolean {
  const definition = ACTION_DEFINITIONS.get(actionId)
  if (definition === undefined) return false
  return state.log.some(
    (event) => event.turnIndex === turn && event.reasonKey === definition.reasonKey,
  )
}

/**
 * Apply exactly one action's settlement. Zhao AI, upkeep and turn advancement
 * are the reducer's job (T4 §0 rule 1 order); this function only owns the
 * action line of the table.
 */
export function resolveActionEffects(state: GameState, action: Action): PatchResult {
  const definition = actionDefinition(action.id)
  const key = definition.reasonKey

  switch (action.id) {
    case 'A1-MARCH':
      return updateState(state, { supply: state.supply - 3, columnMoving: true }, key)

    case 'A1-SCOUT': {
      const sources = addSource(state.intelSources, 'scout')
      return withNote(
        updateState(
          state,
          { supply: state.supply - 4, intel: intelOf(sources), intelSources: sources },
          key,
        ),
        'INTEL_SOURCE_SCOUT',
        'scout',
      )
    }

    case 'A1-FEINT':
      return withNote(
        updateState(
          state,
          {
            supply: state.supply - 5,
            morale: state.morale - 2,
            zhaoConfidence: state.zhaoConfidence + 5,
            zhaoAlert: state.zhaoAlert + 1,
          },
          key,
        ),
        'ZHAO_ALERT_UP',
        state.zhaoAlert + 1,
      )

    case 'A2-INTERCEPT': {
      const sources = addSource(state.intelSources, 'intercept')
      const tags =
        state.intel >= 1
          ? addTags(state.intelTags, ['reject', 'route'])
          : addTags(state.intelTags, ['route'])
      return withNote(
        updateState(
          state,
          {
            supply: state.supply - 3,
            intel: intelOf(sources),
            intelSources: sources,
            intelTags: tags,
          },
          key,
        ),
        state.intel >= 1 ? 'INTEL_TAG_REJECT' : 'INTEL_TAG_ROUTE_ONLY',
        'intercept',
      )
    }

    case 'A2-BRIBE': {
      const sources = addSource(state.intelSources, 'bribe')
      return withNote(
        updateState(
          state,
          {
            supply: state.supply - 7,
            intel: intelOf(sources),
            intelSources: sources,
            intelTags: addTags(state.intelTags, ['reject', 'camp']),
            zhaoAlert: state.zhaoAlert + 1,
          },
          key,
        ),
        'ZHAO_ALERT_UP',
        state.zhaoAlert + 1,
      )
    }

    case 'A2-NOSCOUT':
      return appendNote(state, key, 'no-intel')

    case 'A3-RUSH': {
      const cost = state.columnMoving ? 4 : 6
      return withNote(
        updateState(
          state,
          {
            supply: state.supply - cost,
            morale: state.morale - 4,
            zhaoConfidence: state.zhaoConfidence + 3,
            arriveEarly: true,
            hanMain: { zone: 'pass' },
            columnMoving: false,
          },
          key,
        ),
        'MOD_ARRIVE_EARLY',
      )
    }

    case 'A3-STEADY': {
      const cost = state.columnMoving ? 0 : 2
      return updateState(
        state,
        {
          supply: state.supply - cost,
          zhaoConfidence: state.zhaoConfidence - 2,
          arriveEarly: false,
          hanMain: { zone: 'pass' },
          columnMoving: false,
        },
        key,
      )
    }

    case 'A3-SPLIT': {
      const cost = state.columnMoving ? 2 : 4
      return withNote(
        seq(state, [
          (current) =>
            updateState(
              current,
              {
                supply: current.supply - cost,
                morale: current.morale - 2,
                supplyLineSecured: true,
                hanMain: { zone: 'pass', strength: current.hanMain.strength - 1 },
                columnMoving: false,
              },
              key,
            ),
          (current) => applyCavalryDamage(current, 1, key),
        ]),
        'MOD_SUPPLY_LINE',
      )
    }

    case 'A4-BACKWATER':
      return withNote(
        updateState(
          state,
          {
            zhaoConfidence: state.zhaoConfidence + 8,
            hanMain: { formation: '背水', noRetreat: true, zone: 'bank' },
          },
          key,
        ),
        'MOD_NO_RETREAT',
      )

    case 'A4-TERRAIN':
      return updateState(
        state,
        {
          zhaoConfidence: state.zhaoConfidence - 8,
          hanMain: { formation: '据险', noRetreat: false, zone: 'bank' },
        },
        key,
      )

    case 'A4-HALF':
      return updateState(
        state,
        {
          supply: state.supply - 1,
          morale: state.morale - 1,
          zhaoConfidence: state.zhaoConfidence + 2,
          hanMain: { formation: '半背水', noRetreat: false, zone: 'bank' },
        },
        key,
      )

    case 'A5-WEAKNESS':
      return updateState(
        state,
        {
          morale: state.morale - 5,
          zhaoConfidence: state.zhaoConfidence + (state.intel === 2 ? 17 : 12),
          hanShowedWeakness: true,
        },
        key,
      )

    case 'A5-PROVOKE':
      return withNote(
        updateState(
          state,
          {
            supply: state.supply - 2,
            morale: state.morale - 2,
            zhaoConfidence: state.zhaoConfidence + 9,
            zhaoAlert: state.zhaoAlert + 1,
          },
          key,
        ),
        'ZHAO_ALERT_UP',
        state.zhaoAlert + 1,
      )

    case 'A5-HIDEBANNER':
      return updateState(
        state,
        {
          morale: state.morale - 3,
          zhaoConfidence: state.zhaoConfidence + 6,
          hanHiddenBanner: true,
        },
        key,
      )

    case 'A6-STORM':
      return seq(state, [
        (current) => updateState(current, { supply: current.supply - 3 }, key),
        (current) => resolveCamp(current, 'early'),
      ])

    case 'A6-WAIT':
      return updateState(state, { supply: state.supply - 3 }, key)

    case 'A6-FEIGN':
      return updateState(state, { supply: state.supply - 3, morale: state.morale - 6 }, key)

    case 'A7-WITHDRAW': {
      const loss = state.hanMain.noRetreat ? 5 : 8
      const stomped =
        (state.hanMain.noRetreat && state.morale - loss <= 20) ||
        state.hanMain.formation === '据险'
      return seq(state, [
        (current) =>
          updateState(
            current,
            { morale: current.morale - loss, zhaoMain: { zone: 'bank' } },
            key,
          ),
        (current) =>
          stomped
            ? updateState(
                current,
                { hanMain: { strength: current.hanMain.strength - 1 } },
                'MOD_NO_RETREAT',
              )
            : { state: current, events: [] },
      ])
    }

    case 'A7-HOLD':
      return updateState(
        state,
        { morale: state.morale - 4, zhaoMain: { zone: 'bank' } },
        key,
      )

    case 'A7-CHARGE':
      return updateState(
        state,
        {
          morale: state.morale - 10,
          zhaoMain: {
            strength: state.zhaoMain.strength - 1,
            zone: 'bank',
            depth: Math.max(0, state.zhaoMain.depth - 1) as 0 | 1 | 2,
          },
        },
        key,
      )

    case 'A8-COMMIT-NOW':
      return seq(state, [
        (current) =>
          updateState(
            current,
            { supply: current.supply - 2, hanCavalry: { committed: true } },
            key,
          ),
        (current) =>
          current.zhaoMain.depth === 0
            ? applyCavalryDamage(current, 2, 'CAVALRY_EARLY_LOSS')
            : { state: current, events: [] },
      ])

    case 'A8-WAIT-ALL':
      return updateState(
        state,
        { supply: state.supply - 3, hanCavalry: { committed: true } },
        key,
      )

    case 'A8-BURN':
      return withNote(
        seq(state, [
          (current) =>
            updateState(
              current,
              {
                supply: current.supply + 6,
                hanCavalry: { committed: true },
                splitRaid: true,
                zhaoTurnedEarly: true,
                zhaoCamp: { guard: Math.max(1, current.zhaoCamp.guard - 1) },
              },
              key,
            ),
          (current) => applyCavalryDamage(current, 1, key),
        ]),
        'MOD_SPLIT_RAID',
      )

    case 'A9-FLAGTOWER':
      return seq(state, [
        (current) => updateState(current, { supply: current.supply - 3 }, key),
        (current) => resolveCamp(current, 'flagtower'),
      ])

    case 'A9-GATE':
      return withNote(
        seq(state, [
          (current) => updateState(current, { supply: current.supply - 3 }, key),
          (current) => resolveCamp(current, 'gate'),
        ]),
        'MOD_FLAG_CAP',
        'partial',
      )

    case 'A9-FIRE':
      return withNote(
        withNote(
          seq(state, [
            (current) =>
              updateState(
                current,
                { supply: current.supply - 3, granaryBurned: true, zhaoTurnedEarly: true },
                key,
              ),
            (current) => resolveCamp(current, 'fire'),
          ]),
          'MOD_BURNED_GRANARY',
        ),
        'MOD_FLAG_CAP',
        'partial',
      )

    case 'A10-FLAG-ALL':
      return updateState(
        state,
        { supply: state.supply - 1, morale: state.morale + 10, zhaoCamp: { flag: 'full' } },
        key,
      )

    case 'A10-FLAG-PART':
      // P1-1 / N-4: 0 supply (was -1) so half-flag buys a real resource
      // trade-off against A10-FLAG-ALL instead of being strictly dominated.
      return updateState(
        state,
        { morale: state.morale + 5, zhaoCamp: { flag: 'partial' } },
        key,
      )

    case 'A10-CALL':
      return updateState(
        state,
        {
          morale: state.morale + 7,
          zhaoMain: { strength: state.zhaoMain.strength - 1 },
          zhaoCamp: { flag: 'partial' },
        },
        key,
      )

    case 'A10-STORM':
      return seq(state, [
        (current) =>
          updateState(
            current,
            {
              supply: current.supply - 3,
              morale: current.morale - 6,
              hanMain: { strength: current.hanMain.strength - 1 },
              zhaoMain: { engaged: true },
            },
            key,
          ),
        (current) =>
          resolveCamp(current, 'storm', {
            mainStrengthBefore: state.hanMain.strength,
          }),
      ])

    case 'A11-PINCER': {
      const before = state.zhaoMain.strength
      const collision = before >= 4
      return seq(state, [
        (current) =>
          updateState(current, { supply: current.supply - 3, morale: current.morale - 6 }, key),
        (current) =>
          collision
            ? updateState(
                current,
                {
                  hanMain: { strength: current.hanMain.strength - 1 },
                  morale: current.morale - 6,
                },
                key,
              )
            : updateState(
                current,
                { zhaoMain: { strength: current.zhaoMain.strength - 1 } },
                key,
              ),
        (current) => resolveR11(current, action.id, before),
      ])
    }

    case 'A11-GAP':
      return seq(state, [
        (current) =>
          updateState(current, { supply: current.supply - 2, morale: current.morale - 2 }, key),
        (current) => resolveR11(current, action.id, state.zhaoMain.strength),
      ])

    case 'A11-PURSUE':
      return seq(state, [
        (current) =>
          updateState(
            current,
            {
              supply: current.supply - 5,
              morale: current.morale - 12,
              zhaoMain: { strength: current.zhaoMain.strength - 2 },
            },
            key,
          ),
        (current) => resolveR11(current, action.id, state.zhaoMain.strength),
      ])

    case 'A12-BACKWATER':
    case 'A12-CAVALRY':
    case 'A12-FORESIGHT':
      return resolveAttribution(state, action.id)

    case 'S-HOLD':
      return updateState(state, { morale: state.morale - 2 }, key)

    case 'S-BURN':
      return seq(state, [
        (current) =>
          updateState(
            current,
            {
              supply: current.supply + 6,
              splitRaid: true,
              zhaoCamp: { guard: Math.max(1, current.zhaoCamp.guard - 1) },
            },
            key,
          ),
        (current) => applyCavalryDamage(current, 1, key),
      ])

    case 'S-STORM':
      return seq(state, [
        (current) =>
          updateState(
            current,
            {
              supply: current.supply - 3,
              morale: current.morale - 6,
              hanMain: { strength: current.hanMain.strength - 1 },
              zhaoMain: { engaged: true },
            },
            key,
          ),
        (current) =>
          resolveCamp(current, 'storm', {
            mainStrengthBefore: state.hanMain.strength,
          }),
      ])

    case 'S-NIGHT-SAVE':
      return updateState(
        state,
        { morale: state.morale - 3, zhaoAlert: state.zhaoAlert + 1 },
        key,
      )

    case 'S-NIGHT-IGNORE':
      return updateState(
        state,
        {
          supply: state.supplyLineSecured ? state.supply : state.supply - 3,
          morale: state.morale - 2,
        },
        key,
      )

    case 'S-NIGHT-TRAP':
      return updateState(
        state,
        {
          supply: state.supplyLineSecured ? state.supply : state.supply - 1,
          morale: state.morale - 4,
          zhaoAlert: state.zhaoAlert + 1,
          zhaoCamp: { guard: Math.max(1, state.zhaoCamp.guard - 1) },
        },
        key,
      )
  }

  // Exhaustiveness guard: adding an ActionId without a settlement row must
  // fail loudly instead of silently resolving to `undefined`.
  const unhandled: never = action.id
  throw new Error(`unhandled action settlement: ${String(unhandled)}`)
}

/** Camp attack row for an action, or `null` for non-camp actions. */
export function campAttackOf(actionId: ActionId): ReturnType<typeof campAttackForAction> {
  return campAttackForAction(actionId)
}
