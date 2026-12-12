/**
 * UI-only explanations for locked orders.
 *
 * Availability and its structured reason come directly from
 * `evaluateActionAvailability` in `src/core/actions.ts` (single source of
 * truth). This module only maps structured reason codes to short Chinese copy.
 */
import { evaluateActionAvailability, type UnavailableReason } from '../core/actions'
import { ACTIONS, type ActionDefinition } from '../data/actions'
import type { ActionId, GameState } from '../core/types'
import { actionCopy } from './actionLabels'

export interface LockedAction {
  readonly id: ActionId
  readonly name: string
  readonly reason: string
  readonly kind: 'current' | 'future'
}

export const UNAVAILABLE_REASON_LABEL: Readonly<Record<UnavailableReason, string>> = {
  'unknown-action': '未知军令',
  'wrong-turn': '非本回合军令',
  'siege-branch-locked': '坚守分支不设此令',
  'siege-branch-no-retreat': '坚守分支不可后撤',
  'siege-branch-no-charge': '坚守分支无总攻',
  'not-in-siege-branch': '未进入坚守分支',
  'no-formation': '尚未列阵',
  'morale-below-30': '气不足 30',
  'alert-maxed': '赵营戒备已满',
  'cavalry-not-intact': '轻骑已损',
  'cavalry-already-committed': '轻骑已受命',
  'cavalry-not-committed': '轻骑未受命',
  'cavalry-empty': '轻骑无兵',
  'cavalry-below-2': '轻骑不足 2 档',
  'feigned-in-r6': 'R6 已佯退',
  'camp-already-captured': '已夺营',
  'camp-not-captured': '未夺营',
  'zhao-not-engaged': '赵军未离营',
  'flag-capped': '换旗已封顶',
  'zhao-turned-early': '赵军已回望',
  'intel-below-2': '情报不足',
  'line-not-held': '阵线未整',
  'main-below-2': '主力不足 2 档',
  'outcome-not-resolved': '战斗尚未判定',
  'guard-already-damaged': '守备已损，无法再烧',
}

function branchMatches(definition: ActionDefinition, state: GameState): boolean {
  if (definition.branch === 'main') return true
  if (definition.branch === 'collapse') return !state.siegeBranch
  return state.siegeBranch
}

/** Orders that belong to the current turn and current branch. */
export function currentCandidates(state: GameState): ActionDefinition[] {
  return ACTIONS.filter(
    (definition) =>
      definition.turns.includes(state.turnIndex) && branchMatches(definition, state),
  )
}

function futureForTurn(state: GameState, turn: number): ActionDefinition | null {
  for (const definition of ACTIONS) {
    if (!definition.turns.includes(turn)) continue
    if (!branchMatches(definition, state)) continue
    return definition
  }
  return null
}

export function explainUnavailable(state: GameState, id: ActionId): string {
  const result = evaluateActionAvailability(state, id)
  if (result.available) return ''
  return UNAVAILABLE_REASON_LABEL[result.reason]
}

/**
 * Up to three rows: current-turn locks first (the actionable explanation),
 * then the nearest future orders as "R# 才可用".
 */
export function lockedActions(
  state: GameState,
  available: readonly ActionId[],
): LockedAction[] {
  const availableSet = new Set(available)
  const rows: LockedAction[] = []

  for (const definition of currentCandidates(state)) {
    if (availableSet.has(definition.id)) continue
    rows.push({
      id: definition.id,
      name: actionCopy(definition.id).name,
      reason: explainUnavailable(state, definition.id),
      kind: 'current',
    })
  }

  if (rows.length < 3) {
    const current = state.turnIndex
    for (let turn = current + 1; turn <= 12 && rows.length < 3; turn += 1) {
      const definition = futureForTurn(state, turn)
      if (definition === null) continue
      rows.push({
        id: definition.id,
        name: actionCopy(definition.id).name,
        reason: `R${turn} 才可用`,
        kind: 'future',
      })
    }
  }

  return rows.slice(0, 3)
}
