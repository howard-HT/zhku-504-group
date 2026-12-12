import { useState } from 'react'
import type { GameState } from '../core/types'
import type { TurnLogEntry } from './logText'
import { turnCopyOf } from './turnCopy'

export function logActionLabel(state: GameState, entry: TurnLogEntry): string {
  if (entry.actionName !== null) return entry.actionName
  if (entry.turn === 12) return '归因待写'
  return state.earlyEnd ? '早收束 · 未落令' : '未记录'
}

// Unwind the final values through the log. Multiple writes to a field (e.g.
// action cost and upkeep) must count towards a single turn's net change.
function resourcesAt(state: GameState, turn: number) {
  const resources = [
    { field: 'supply', label: '粮草', final: state.supply },
    { field: 'morale', label: '士气', final: state.morale },
    { field: 'intel', label: '情报', final: state.intel },
    { field: 'zhaoConfidence', label: '轻敌度', final: state.zhaoConfidence },
    { field: 'zhaoMain.depth', label: '离营深度', final: state.zhaoMain.depth },
  ]
  return resources.map(({ field, label, final }) => {
    let after = final
    let before = final
    for (let i = state.log.length - 1; i >= 0; i--) {
      const event = state.log[i]
      if (event.turnIndex < turn) break
      if (event.field !== field || typeof event.oldValue !== 'number') continue
      before = event.oldValue
      if (event.turnIndex > turn) after = before
    }
    return { label, before, after }
  })
}

export function DebriefTimeline({
  state,
  log,
}: {
  state: GameState
  log: readonly TurnLogEntry[]
}) {
  const [index, select] = useState(0)
  const selected = log[index]
  const resources = resourcesAt(state, selected.turn)
  const milestones = selected.changes.filter(
    (change) => !/^(粮|气|情报|轻敌|离营深度) /.test(change),
  )
  return (
    <section className="db-panel db-log" data-testid="debrief-log">
      <div className="db-panel-head">
        <h2>十二回合决策日志</h2>
        <span>选择回合查看记录</span>
      </div>
      <ol className="db-log-list">
        {log.map((entry, i) => (
          <li key={entry.turn} data-debrief-turn={entry.turn}>
            <button
              type="button"
              className="db-round"
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              <span>R{String(entry.turn).padStart(2, '0')}</span>
              {logActionLabel(state, entry)}
            </button>
            <p className="db-print-round">
              {entry.title} · {entry.changes.join(' · ') || '无关键状态变化'}
            </p>
          </li>
        ))}
      </ol>
      <div className="db-replay" aria-live="polite" aria-atomic="true">
        <div className="db-replay-head">
          <h3>
            第{selected.turn}回合 · {selected.title}
          </h3>
          <div>
            <button
              className="db-btn"
              type="button"
              disabled={index === 0}
              onClick={() => select(index - 1)}
            >
              上一回合
            </button>
            <button
              className="db-btn"
              type="button"
              disabled={index === log.length - 1}
              onClick={() => select(index + 1)}
            >
              下一回合
            </button>
          </div>
        </div>
        <p className="db-decision">{logActionLabel(state, selected)}</p>
        {selected.actionName !== null && (
          <>
            <p>{turnCopyOf(selected.turn).question}</p>
            <dl className="db-resources">
              {resources.map(({ label, before, after }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {before} → <strong>{after}</strong>
                    <small>
                      {after === before ? '持平' : (after > before ? '+' : '') + (after - before)}
                    </small>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {milestones.length > 0 && <p>关键记录 · {milestones.join('　')}</p>}
      </div>
    </section>
  )
}
