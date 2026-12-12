/**
 * 军令面板：只渲染引擎给出的可用行动，点击即调用 applyAction。
 * R12 选择后改为战报/评分收束面板。
 */
import { useEffect } from 'react'
import type { ActionId, GameState } from '../core/types'
import { actionContextHint, actionCopy, actionLetter } from './actionLabels'
import { ATTRIBUTION_LABEL, FAILURE_LABEL, OUTCOME_LABEL } from './status'

interface ActionPanelProps {
  readonly state: GameState
  readonly available: readonly ActionId[]
  readonly error: string | null
  readonly hotkeysDisabled?: boolean
  readonly onChoose: (id: ActionId) => void
  readonly onRestart: () => void
}

export function ActionPanel({
  state,
  available,
  error,
  hotkeysDisabled = false,
  onChoose,
  onRestart,
}: ActionPanelProps) {
  const finished = state.reportAttribution !== null

  useEffect(() => {
    if (finished || hotkeysDisabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const index = Number(event.key) - 1
      if (!Number.isInteger(index) || index < 0 || index >= available.length) return
      const target = event.target as HTMLElement | null
      if (target !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      event.preventDefault()
      onChoose(available[index] as ActionId)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [available, finished, hotkeysDisabled, onChoose])

  if (finished) {
    return <ResultPanel state={state} onRestart={onRestart} />
  }

  return (
    <section className="panel act-panel">
      <div className="panel-head">
        <h2>{state.turnIndex === 12 ? '战报归因' : '选择军令'}</h2>
        <span className="note">点击或按数字键落令 · 不可撤回</span>
      </div>
      {error && (
        <p role="alert" className="act-error">
          {error}
        </p>
      )}

      <div className="acts" key={state.turnIndex}>
        {available.map((id, index) => {
          const item = actionCopy(id)
          const letter = actionLetter(index)
          const contextHint = actionContextHint(state, id)
          return (
            <article className="act" key={id} data-testid={`action-card-${id}`}>
              <div className="act-top">
                <span className="abbr">{letter}</span>
                <h3 className="act-head-name">{item.name}</h3>
                <span className={`risk ${item.riskLevel}`}>{item.riskLabel}</span>
                <button
                  className="order-btn"
                  type="button"
                  disabled={hotkeysDisabled}
                  data-testid={`action-${id}`}
                  aria-keyshortcuts={String(index + 1)}
                  aria-label={`${item.name}：落令 ${letter}，数字键 ${index + 1}`}
                  onClick={() => onChoose(id)}
                >
                  {state.turnIndex === 12 ? '归因' : '落令'}
                  <span className="key" aria-hidden="true">
                    {index + 1}
                  </span>
                </button>
              </div>
              <div className="act-rows">
                {state.turnIndex !== 12 && (
                  <div className="a-row">
                    <span className="a-lab cost">收支</span>
                    <p>{item.cost}</p>
                  </div>
                )}
                <div className="a-row">
                  <span className="a-lab">{state.turnIndex === 12 ? '归因' : '收益'}</span>
                  <p>{item.effect}</p>
                </div>
                <div className="a-row r">
                  <span className="a-lab r">{state.turnIndex === 12 ? '评分' : '风险'}</span>
                  <p>{item.risk}</p>
                </div>
                {contextHint !== null && (
                  <p className="act-context-hint" data-testid={`action-hint-${id}`}>
                    {contextHint}
                  </p>
                )}
              </div>
            </article>
          )
        })}
        {available.length === 0 && (
          <div className="act-empty">
            本回合没有可用军令。请检查战斗是否已结束，或点击「重新开始」。
          </div>
        )}
      </div>
    </section>
  )
}

function ResultPanel({ state, onRestart }: { state: GameState; onRestart: () => void }) {
  const outcome = state.battleOutcome
  const attribution = state.reportAttribution
  const score = state.score

  return (
    <section className="panel act-panel result-panel">
      <div className="panel-head">
        <h2>战报已封</h2>
        <span className="note">R12 · 归因已写入 · 不再改胜负</span>
      </div>
      <div className="result-body">
        <p className="result-kicker">第十二回合 · 归因</p>
        <h3 className={`result-outcome ${outcome ?? 'unknown'}`}>
          {outcome === null ? '胜负未写入' : OUTCOME_LABEL[outcome]}
        </h3>
        <p className="result-attribution">
          归因：{attribution === null ? '未写' : ATTRIBUTION_LABEL[attribution]}
        </p>

        {score !== null ? (
          <>
            <div className="result-score">
              <span className="result-total">{score.total}</span>
              <span className="result-grade">等第 {score.grade || '—'}</span>
            </div>
            <dl className="result-breakdown">
              <div>
                <dt>准备</dt>
                <dd>{score.prepare}</dd>
              </div>
              <div>
                <dt>代价</dt>
                <dd>{score.cost}</dd>
              </div>
              <div>
                <dt>归因</dt>
                <dd>{score.attribution}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="result-note">评分未写入。</p>
        )}

        {state.failureLocked !== null && (
          <p className="result-failure">败因锁：{FAILURE_LABEL[state.failureLocked]}</p>
        )}
        <p className="result-note">
          胜负在 R11 末写入；R12 只写归因与评分。日志与原文卡保留在下方，可逐条回看。
        </p>
        <button className="restart-inline" type="button" onClick={onRestart}>
          再开一局
        </button>
      </div>
    </section>
  )
}
