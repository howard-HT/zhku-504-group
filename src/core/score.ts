/**
 * T12 review score (T2 §8.1). Pure read-only projection: it never writes the
 * state, never changes `battleOutcome`, and is only displayed on the review
 * page. Callers must resolve the battle outcome first.
 */
import type { GameState, Grade, ScoreState } from './types'
import { fourConditionsMet } from './outcome'

function prepareScore(state: GameState): number {
  const intel = state.intel === 2 ? 16 : state.intel === 1 ? 8 : 0
  const sortie =
    state.zhaoSortie === 'full' ? 12 : state.zhaoSortie === 'partial' ? 6 : 0
  const cavalry =
    state.hanCavalry.strength >= 2 ? 8 : state.hanCavalry.strength === 1 ? 4 : 0
  const arrival = state.arriveEarly && state.hanMain.formation !== null ? 4 : 0
  return intel + sortie + cavalry + arrival
}

function costScore(state: GameState): number {
  const supply = state.supply >= 25 ? 15 : state.supply >= 15 ? 10 : 4
  const morale = state.morale >= 50 ? 12 : state.morale >= 30 ? 7 : 2
  const lost = state.hanCavalry.status === 'destroyed'
    ? 1
    : (3 - state.hanCavalry.strength) / 3
  const cavalry = lost < 0.25 ? 8 : lost < 0.5 ? 4 : 0
  return supply + morale + cavalry
}

function attributionScore(state: GameState): number {
  switch (state.reportAttribution) {
    case 'backwater':
      return 4
    case 'cavalry':
      return state.hanCavalry.strength >= 2 ? 18 : 12
    case 'foresight':
      return fourConditionsMet(state) ? 25 : 10
    case null:
      return 0
  }
}

function gradeOf(total: number): Grade {
  if (total >= 90) return '甲'
  if (total >= 75) return '乙'
  if (total >= 60) return '丙'
  return '丁'
}

/** `prepare + cost + attribution` out of 100, graded 甲乙丙丁. */
export function scoreRun(state: GameState): ScoreState {
  const prepare = prepareScore(state)
  const cost = costScore(state)
  const attribution = attributionScore(state)
  const total = prepare + cost + attribution
  return {
    prepare,
    cost,
    attribution,
    total,
    grade: gradeOf(total),
  }
}
