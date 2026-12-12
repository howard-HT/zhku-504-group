/**
 * UI-only status labels. Reads derived state; never writes it.
 */
import { campStatusOf } from '../core/derive'
import type { BattleOutcome, FailureCode, GameState, Attribution, Zone } from '../core/types'

export const ZONE_LABEL: Readonly<Record<Zone, string>> = {
  approach: '道外',
  pass: '井陉道',
  bank: '背水岸',
  hills: '山后',
  camp: '赵营旗台',
}

export function zoneLabel(zone: Zone): string {
  return ZONE_LABEL[zone]
}

export interface CampStamp {
  readonly label: string
  readonly rank: '1' | '4' | '9' | '—'
  readonly tone: 'zhu' | 'ink' | 'muted'
  readonly note: string
}

export function campStampOf(state: GameState): CampStamp {
  const status = campStatusOf(state)
  switch (status) {
    case 'captured':
      return { label: '汉帜', rank: '—', tone: 'zhu', note: '已夺营' }
    case 'retaken':
      return { label: '回救', rank: '—', tone: 'zhu', note: '得而复失' }
    case 'empty':
      return { label: '空壁', rank: '1', tone: 'zhu', note: '满出营' }
    case 'partial':
      return { label: '半空', rank: '4', tone: 'zhu', note: '4/6 出营' }
    case 'siege':
      return { label: '坚守', rank: '9', tone: 'ink', note: '赵军未出' }
    case 'uncommitted':
    default:
      return { label: '未决', rank: '—', tone: 'muted', note: 'R6 判定' }
  }
}

export function formationLabel(state: GameState): string {
  const formation = state.hanMain.formation
  if (formation === null) return '未列阵'
  return formation === '半背水' ? '半背水阵' : formation
}

export function lineLabel(state: GameState): string {
  return state.hanMain.lineHeld ? '阵线整' : '阵线未整'
}

export const OUTCOME_LABEL: Readonly<Record<BattleOutcome, string>> = {
  historical: '历史性胜利',
  pyrrhic: '惨胜',
  defeat: '失败',
}

export const ATTRIBUTION_LABEL: Readonly<Record<Attribution, string>> = {
  backwater: '背水之勇',
  cavalry: '奇兵之巧',
  foresight: '先知与条件',
}

export const FAILURE_LABEL: Readonly<Record<FailureCode, string>> = {
  supply: '缺粮',
  rout: '溃散',
  cavalry: '奇兵被歼',
  camp: '夺营失败',
  siege: '坚守拖败',
}

export function outcomeLabel(state: GameState): string {
  return state.battleOutcome === null ? '胜负未定' : OUTCOME_LABEL[state.battleOutcome]
}
