/**
 * UI-only projection of the append-only engine log.
 *
 * This module reads `GameState.log` and turns it into a compact "前情 / 日志"
 * view. It never writes state and never invents values: every line comes from
 * one recorded `Event`.
 */
import { ACTION_DEFINITIONS, type ActionDefinition } from '../data/actions'
import type { Event, GameState, StateValue } from '../core/types'
import { actionCopy } from './actionLabels'
import { turnCopyOf } from './turnCopy'

export interface TurnLogEntry {
  readonly turn: number
  readonly title: string
  readonly actionName: string | null
  readonly changes: readonly string[]
  readonly current: boolean
}

const FIELD_LABEL: Readonly<Record<string, string>> = {
  supply: '粮',
  morale: '气',
  intel: '情报',
  zhaoConfidence: '轻敌',
  zhaoAlert: '戒备',
  zhaoSortie: '赵军出营',
  zhaoMain: '赵军',
  'zhaoMain.depth': '离营深度',
  'zhaoMain.strength': '赵军',
  'zhaoMain.zone': '赵军位置',
  'zhaoMain.routed': '赵军溃',
  'zhaoMain.escaped': '走脱',
  'hanMain.strength': '汉军主力',
  'hanMain.zone': '主力位置',
  'hanMain.formation': '阵形',
  'hanMain.noRetreat': '无退路',
  'hanMain.lineHeld': '阵线',
  'hanMain.engaged': '接战',
  'hanCavalry.strength': '轻骑',
  'hanCavalry.zone': '轻骑位置',
  'hanCavalry.committed': '轻骑受命',
  'hanCavalry.status': '轻骑状态',
  'zhaoCamp.guard': '守军',
  'zhaoCamp.captured': '夺营',
  'zhaoCamp.flag': '赵帜',
  'zhaoCamp.retaken': '回救',
  flagCap: '换旗封顶',
  arriveEarly: '先到',
  hanMain: '汉军主力',
  hanCavalry: '轻骑',
  zhaoCamp: '赵营',
  battleOutcome: '战果',
  reportAttribution: '归因',
}

const VALUE_LABEL: Readonly<Record<string, string>> = {
  approach: '道外',
  pass: '井陉道',
  bank: '背水岸',
  hills: '山后',
  camp: '赵营',
  none: '无',
  partial: '半',
  full: '全',
  intact: '完整',
  spent: '已耗',
  destroyed: '已歼',
  null: '未定',
  true: '是',
  false: '否',
  historical: '历史性胜利',
  pyrrhic: '惨胜',
  defeat: '失败',
  backwater: '背水之勇',
  cavalry: '奇兵之巧',
  foresight: '先知与条件',
  背水: '背水阵',
  据险: '据险阵',
  半背水: '半背水阵',
}

const PRIORITY = [
  'supply',
  'morale',
  'intel',
  'zhaoConfidence',
  'zhaoSortie',
  'zhaoMain.depth',
  'hanCavalry.strength',
  'hanMain.strength',
  'zhaoMain.strength',
  'zhaoCamp.guard',
  'zhaoCamp.captured',
  'zhaoCamp.flag',
  'hanMain.zone',
  'hanCavalry.zone',
  'zhaoMain.zone',
  'zhaoAlert',
  'battleOutcome',
  'reportAttribution',
] as const

/**
 * Debrief rows prefer battlefield milestones over the maintenance drip, so
 * each of the 12 rows names what actually changed that round.
 */
const DEBRIEF_PRIORITY = [
  'battleOutcome',
  'reportAttribution',
  'zhaoCamp.captured',
  'zhaoCamp.flag',
  'zhaoMain.routed',
  'zhaoMain.escaped',
  'zhaoSortie',
  'hanCavalry.committed',
  'hanCavalry.strength',
  'hanMain.formation',
  'hanMain.lineHeld',
  'zhaoMain.depth',
  'intel',
  'zhaoConfidence',
  'zhaoAlert',
  'zhaoCamp.guard',
  'hanMain.zone',
  'zhaoMain.zone',
  'hanCavalry.zone',
  'flagCap',
  'supply',
  'morale',
] as const

const DEPTH_LABEL: Readonly<Record<number, string>> = {
  0: '近壁',
  1: '中段',
  2: '临水',
}

function valueLabel(field: string, value: StateValue): string {
  if (value === null) return VALUE_LABEL.null
  if (field === 'zhaoMain.depth' && typeof value === 'number') {
    return DEPTH_LABEL[value] ?? String(value)
  }
  if (typeof value === 'boolean') return value ? VALUE_LABEL.true : VALUE_LABEL.false
  if (typeof value === 'string') return VALUE_LABEL[value] ?? value
  return String(value)
}

function fieldLabel(field: string): string {
  return FIELD_LABEL[field] ?? field
}

function actionDefsByReason(): ReadonlyMap<string, readonly ActionDefinition[]> {
  const map = new Map<string, ActionDefinition[]>()
  for (const definition of ACTION_DEFINITIONS.values()) {
    const list = map.get(definition.reasonKey)
    if (list === undefined) map.set(definition.reasonKey, [definition])
    else list.push(definition)
  }
  return map
}

const ACTION_BY_REASON = actionDefsByReason()

function branchMatches(definition: ActionDefinition, state: GameState): boolean {
  if (definition.branch === 'main') return true
  if (definition.branch === 'collapse') return !state.siegeBranch
  return state.siegeBranch
}

function actionNameForTurn(state: GameState, turn: number): string | null {
  const events = state.log.filter((event) => event.turnIndex === turn)
  for (const event of events) {
    const candidates = ACTION_BY_REASON.get(event.reasonKey)
    if (candidates === undefined) continue
    for (const definition of candidates) {
      if (!definition.turns.includes(turn)) continue
      if (!branchMatches(definition, state)) continue
      return actionCopy(definition.id).name
    }
  }
  return null
}

function changesForTurn(
  state: GameState,
  turn: number,
  limit = 2,
  priority: readonly string[] = PRIORITY,
): string[] {
  const latest = new Map<string, Event>()
  for (const event of state.log) {
    if (event.turnIndex !== turn) continue
    latest.set(event.field, event)
  }

  const changes: string[] = []
  for (const field of priority) {
    const event = latest.get(field)
    if (event === undefined) continue
    if (Object.is(event.oldValue, event.newValue)) continue
    changes.push(
      `${fieldLabel(field)} ${valueLabel(field, event.oldValue)}→${valueLabel(field, event.newValue)}`,
    )
    if (changes.length >= limit) break
  }
  return changes
}

/**
 * Up to three recent rounds, oldest first. The current round is appended even
 * before it has log entries, so the panel always explains where the player is.
 */
export function summarizeTurns(state: GameState): TurnLogEntry[] {
  const current = state.turnIndex
  const start = Math.max(1, current - 2)
  const entries: TurnLogEntry[] = []
  for (let turn = start; turn <= current; turn += 1) {
    entries.push({
      turn,
      title: turnCopyOf(turn).title,
      actionName: actionNameForTurn(state, turn),
      changes: changesForTurn(state, turn),
      current: turn === current,
    })
  }
  return entries
}

/**
 * All 12 rounds for the T13 debrief. Unlike `summarizeTurns`, this returns the
 * full run and up to three milestone changes per round. It still reads only
 * recorded events; a round without a decision stays explicitly blank.
 */
export function debriefTurns(state: GameState): TurnLogEntry[] {
  const entries: TurnLogEntry[] = []
  for (let turn = 1; turn <= 12; turn += 1) {
    entries.push({
      turn,
      title: turnCopyOf(turn).title,
      actionName: actionNameForTurn(state, turn),
      changes: changesForTurn(state, turn, 3, DEBRIEF_PRIORITY),
      current: turn === state.turnIndex,
    })
  }
  return entries
}

/** One-line explanation used by the map footer / decision ribbon. */
export function lastActionLine(state: GameState): string {
  const current = state.turnIndex
  for (let turn = current; turn >= 1; turn -= 1) {
    const name = actionNameForTurn(state, turn)
    if (name !== null) return `R${turn} 已落令：${name}`
  }
  return '尚未落令'
}
