/**
 * Pure Markdown export for the post-battle debrief report.
 * Uses only read-only GameState projections; no Electron IPC required.
 */
import type { GameState } from '../core/types'
import {
  ATTRIBUTION_REVIEW,
  ENDING_COPY,
  SCORE_DIMENSIONS,
  attributionMatchesLog,
  attributionNote,
  conditionGroupsOf,
  conditionHintsOf,
} from './debriefCopy'
import { debriefTurns } from './logText'

export function formatDebriefMarkdown(state: GameState): string {
  const outcome = state.battleOutcome
  if (outcome === null) {
    return '# 背水之前 · 战报\n\n战斗尚未判定。\n'
  }

  const ending = ENDING_COPY[outcome]
  const lines: string[] = [
    `# 背水之前 · 井陉之战复盘战报`,
    '',
    `- **战果**：${ending.title}${state.earlyEnd ? '（早收束）' : ''}`,
    `- **回合**：R${state.turnIndex}/12`,
  ]

  if (state.score !== null) {
    lines.push(
      `- **复盘评分**：${state.score.total}/100（等第 ${state.score.grade || '—'}）${
        outcome === 'defeat' ? ' — 败局不计入胜绩，此分仅统计筹备与损耗' : ''
      }`,
    )
    for (const dim of SCORE_DIMENSIONS) {
      lines.push(`  - ${dim.label}：${state.score[dim.key]}/${dim.max}（${dim.note}）`)
    }
  } else {
    lines.push('- **复盘评分**：未写入（待 R12 归因）')
  }

  if (state.reportAttribution !== null) {
    const match = attributionMatchesLog(state)
    lines.push(
      `- **R12 归因**：${ATTRIBUTION_REVIEW[state.reportAttribution].title}（${
        match ? '与日志相符' : '与日志不符'
      }）`,
    )
    lines.push(`  - ${attributionNote(state)}`)
  }

  lines.push('', '## 条件清单', '')
  for (const group of conditionGroupsOf(state)) {
    lines.push(`### ${group.title}（${group.note}）`)
    for (const row of group.rows) {
      lines.push(`- ${row.label}：**${row.value}**`)
    }
    lines.push('')
  }

  lines.push('## 缺失条件提示', '')
  for (const hint of conditionHintsOf(state)) {
    lines.push(`- ${hint.text}`)
  }

  lines.push('', '## 十二回合决策日志', '')
  for (const entry of debriefTurns(state)) {
    const actionLabel =
      entry.actionName ??
      (state.earlyEnd ? '早收束 · 未落令' : entry.turn === 12 ? '归因待写' : '未记录')
    const changes = entry.changes.length > 0 ? entry.changes.join(' · ') : '无关键状态变化'
    lines.push(`- **R${String(entry.turn).padStart(2, '0')}**｜${actionLabel}｜${entry.title}：${changes}`)
  }

  lines.push('')
  return lines.join('\n')
}

export function downloadDebriefMarkdown(state: GameState): void {
  const content = formatDebriefMarkdown(state)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `beishui-debrief-R${state.turnIndex}.md`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
