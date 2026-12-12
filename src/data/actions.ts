/**
 * T12 static action table (T4 §1).
 *
 * 43 rows: the 36 main actions (three per turn), the collapse action
 * `A10-STORM`, and the six siege-branch `S-*` actions. This module is static
 * metadata only — availability predicates and numeric effects live in
 * `src/core/actions.ts` and read the ids defined here.
 *
 * `label` is intentionally an empty placeholder: display copy and risk
 * warnings belong to T8/A (engine-contract §3.2). The engine only knows
 * `ActionId`, `reasonKey` and the turn/branch metadata.
 *
 * No UI, no React, no DOM, no randomness, no time dependency.
 */
import type { ActionId, ReasonKey } from '../core/types'

/** `main` = the 36 counted actions; `collapse`/`siege` = replacement rows. */
export type ActionBranch = 'main' | 'collapse' | 'siege'

export interface ActionDefinition {
  readonly id: ActionId
  /** Primary log reason key for this action's settlement (T4 §1). */
  readonly reasonKey: ReasonKey
  /** Placeholder for T8 copy; the engine never renders it. */
  readonly label: string
  readonly branch: ActionBranch
  /** Turns in which the action is offered (availability still checks state). */
  readonly turns: readonly number[]
}

const MAIN_TURNS: Readonly<Record<string, number>> = {
  A1: 1,
  A2: 2,
  A3: 3,
  A4: 4,
  A5: 5,
  A6: 6,
  A7: 7,
  A8: 8,
  A9: 9,
  A10: 10,
  A11: 11,
  A12: 12,
}

function main(id: ActionId, reasonKey: ReasonKey): ActionDefinition {
  const prefix = id.slice(0, id.indexOf('-'))
  const turn = MAIN_TURNS[prefix]
  if (turn === undefined) throw new Error(`main action without a turn: ${id}`)
  return { id, reasonKey, label: '', branch: 'main', turns: [turn] }
}

function extra(
  id: ActionId,
  reasonKey: ReasonKey,
  branch: Exclude<ActionBranch, 'main'>,
  turns: readonly number[],
): ActionDefinition {
  return { id, reasonKey, label: '', branch, turns }
}

/** Every action exactly once, in T4 §1 order. */
export const ACTIONS: readonly ActionDefinition[] = Object.freeze([
  main('A1-MARCH', 'ACT_MARCH'),
  main('A1-SCOUT', 'ACT_SCOUT'),
  main('A1-FEINT', 'ACT_FEINT'),

  main('A2-INTERCEPT', 'ACT_INTERCEPT'),
  main('A2-BRIBE', 'ACT_BRIBE'),
  main('A2-NOSCOUT', 'ACT_NO_INTEL'),

  main('A3-RUSH', 'ACT_RUSH'),
  main('A3-STEADY', 'ACT_STEADY'),
  main('A3-SPLIT', 'ACT_SPLIT'),

  main('A4-BACKWATER', 'ACT_FORM_BACKWATER'),
  main('A4-TERRAIN', 'ACT_FORM_TERRAIN'),
  main('A4-HALF', 'ACT_FORM_HALF'),

  main('A5-WEAKNESS', 'ACT_SHOW_WEAKNESS'),
  main('A5-PROVOKE', 'ACT_PROVOKE'),
  main('A5-HIDEBANNER', 'ACT_HIDE_BANNER'),

  main('A6-STORM', 'ACT_STORM_EARLY'),
  main('A6-WAIT', 'ACT_WAIT_WINDOW'),
  main('A6-FEIGN', 'ACT_FEIGN_DEEP'),

  main('A7-WITHDRAW', 'ACT_WITHDRAW_FEIGN'),
  main('A7-HOLD', 'ACT_HOLD_LINE'),
  main('A7-CHARGE', 'ACT_COUNTERCHARGE'),

  main('A8-COMMIT-NOW', 'ACT_CAV_COMMIT_NOW'),
  main('A8-WAIT-ALL', 'ACT_CAV_WAIT'),
  main('A8-BURN', 'ACT_BURN_SUPPLY'),

  main('A9-FLAGTOWER', 'ACT_TAKE_FLAGTOWER'),
  main('A9-GATE', 'ACT_TAKE_GATE'),
  main('A9-FIRE', 'ACT_FIRE_CAMP'),

  main('A10-FLAG-ALL', 'ACT_FLAG_ALL'),
  main('A10-FLAG-PART', 'ACT_FLAG_PART'),
  main('A10-CALL', 'ACT_CALL_SURRENDER'),

  main('A11-PINCER', 'ACT_PINCER'),
  main('A11-GAP', 'ACT_LEAVE_GAP'),
  main('A11-PURSUE', 'ACT_PURSUE'),

  main('A12-BACKWATER', 'ACT_ATTR_BACKWATER'),
  main('A12-CAVALRY', 'ACT_ATTR_CAVALRY'),
  main('A12-FORESIGHT', 'ACT_ATTR_FORESIGHT'),

  extra('A10-STORM', 'ACT_STORM_CAMP', 'collapse', [10]),

  extra('S-HOLD', 'ACT_SIEGE_HOLD', 'siege', [7, 8, 10]),
  // P0-1: the burn window opens at R7 so the siege branch never has a
  // one-order turn; the guard predicate in core/actions.ts still makes it a
  // once-per-run investment (guard 3 -> 2).
  extra('S-BURN', 'ACT_BURN_SUPPLY', 'siege', [7, 8]),
  extra('S-STORM', 'ACT_SIEGE_STORM', 'siege', [10]),
  extra('S-NIGHT-SAVE', 'ACT_SIEGE_NIGHT_SAVE', 'siege', [9]),
  extra('S-NIGHT-IGNORE', 'ACT_SIEGE_NIGHT_IGNORE', 'siege', [9]),
  extra('S-NIGHT-TRAP', 'ACT_SIEGE_NIGHT_TRAP', 'siege', [9]),
])

const BY_ID: ReadonlyMap<ActionId, ActionDefinition> = new Map(
  ACTIONS.map((definition) => [definition.id, definition]),
)

export const ACTION_DEFINITIONS = BY_ID

export function actionDefinition(id: ActionId): ActionDefinition {
  const definition = BY_ID.get(id)
  if (definition === undefined) {
    throw new Error(`unknown action id: ${String(id)}`)
  }
  return definition
}
