/**
 * 首回合呈现前军来报，其后只展示日志中的已结算变化。
 */
import type { GameState } from '../core/types'
import { debriefTurns } from './logText'
import { turnCopyOf } from './turnCopy'

interface DispatchLogProps {
  readonly state: GameState
}

export function DispatchLog({ state }: DispatchLogProps) {
  const entries = debriefTurns(state)
    .filter((entry) => entry.actionName !== null)
    .slice(-2)
  const opening = turnCopyOf(1)

  return (
    <section className="panel log-panel" data-testid="log-panel">
      <div className="panel-head">
        <h2>战报</h2>
        <span className="note">
          {state.earlyEnd ? '战局已提前结束' : entries.length ? '近期军令' : '前军来报'}
        </span>
      </div>
      <div className="log-body" key={state.turnIndex}>
        {state.turnIndex === 1 && <p className="opening-report">{opening.report}</p>}
        {entries.length === 0 && state.turnIndex !== 1 && <p>暂无军令记录。</p>}
        {entries.map((entry) => (
          <article className="entry" key={entry.turn}>
            <h3>
              <span>R{entry.turn}</span>
              {entry.actionName}
            </h3>
            <p>{entry.changes.length > 0 ? entry.changes.join(' · ') : '尚无结算变化'}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
