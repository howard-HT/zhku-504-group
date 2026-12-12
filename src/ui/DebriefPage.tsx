/**
 * T13 review / evidence / anti-success page.
 *
 * Read-only view over the finished `GameState`: 12-round decision log,
 * condition checklist, layered quote cards, the "backwater is not
 * reproducible" conclusion and the what-if card. No rule is evaluated here;
 * every number is either stored (`state`) or written by `score.ts`.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { GameState } from '../core/types'
import { downloadDebriefMarkdown } from './debriefExport'
import { DebriefTimeline, logActionLabel } from './DebriefTimeline'
import { debriefTurns } from './logText'
import {
  ATTRIBUTION_REVIEW,
  CLOSING,
  ENDING_COPY,
  IRREPRODUCIBLE,
  SCORE_DIMENSIONS,
  WHAT_IF,
  attributionMatchesLog,
  attributionNote,
  conditionGroupsOf,
  conditionHintsOf,
  parseLayeredNote,
  scoreTotalNote,
} from './debriefCopy'
import { turnCopyOf } from './turnCopy'

interface DebriefPageProps {
  readonly state: GameState
  readonly onRestart: () => void
  /** Only offered before R12 attribution is written. */
  readonly onBack?: () => void
}

const tabs = ['战局总览', '十二回合', '胜负分析', '史实对照'] as const

function prefersStill() {
  return (
    document.documentElement.dataset.motion === 'off' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

function ScoreTotal({ total }: { total: number }) {
  const [count, setCount] = useState(total)
  useEffect(() => {
    if (prefersStill() || !window.requestAnimationFrame) return
    const start = performance.now()
    let frame = requestAnimationFrame(tick)
    function tick(time: number) {
      const progress = Math.max(0, Math.min(1, (time - start) / 680))
      setCount(Math.round(total * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(frame)
  }, [total])
  return (
    <strong data-testid="score-total">
      <span className="db-numeric">{total}</span>
      <span aria-hidden="true" data-count={count} />
    </strong>
  )
}

function scoreWidth(value: number, max: number): CSSProperties {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return { width: `${pct}%` }
}

export function DebriefPage({ state, onRestart, onBack }: DebriefPageProps) {
  const [tab, setTab] = useState(0)
  const tabsRef = useRef<HTMLDivElement>(null)
  const whatIfRef = useRef<HTMLElement>(null)
  const jumpToWhatIf = useRef(false)

  useEffect(() => {
    tabsRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }, [])

  function focusWhatIf() {
    whatIfRef.current?.focus({ preventScroll: true })
    whatIfRef.current?.scrollIntoView?.({
      behavior: prefersStill() ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  useEffect(() => {
    if (jumpToWhatIf.current) {
      jumpToWhatIf.current = false
      focusWhatIf()
    }
  }, [tab])

  function scrollToWhatIf() {
    if (tab === 3) return focusWhatIf()
    jumpToWhatIf.current = true
    setTab(3)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    let next = tab
    switch (event.key) {
      case 'ArrowRight':
        next = (tab + 1) % tabs.length
        break
      case 'ArrowLeft':
        next = (tab + tabs.length - 1) % tabs.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = tabs.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    setTab(next)
    tabsRef.current?.querySelectorAll('button')[next]?.focus()
  }

  function panel(index: number) {
    return {
      id: 'db-view-' + index,
      role: 'tabpanel',
      'aria-labelledby': 'db-tab-' + index,
      hidden: tab !== index,
      tabIndex: 0,
      className: 'db-view',
    }
  }

  const outcome = state.battleOutcome
  if (outcome === null) return null

  const ending = ENDING_COPY[outcome]
  const score = state.score
  const attribution = state.reportAttribution
  const groups = conditionGroupsOf(state)
  const hints = conditionHintsOf(state)
  const log = debriefTurns(state)
  const quotes = [4, 5, 12].map((turn) => ({ ...turnCopyOf(turn).quote, turn }))
  const match = attributionMatchesLog(state)

  return (
    <div className="debrief-page" data-testid="debrief-page" role="region" aria-label="复盘与归因">
      <header className="db-head">
        <div className="db-seal" aria-hidden="true">
          <span>复</span>
        </div>

        <div className="db-titleblock">
          <p className="db-kicker">
            {attribution === null ? '战报预览 · 待归因' : ending.kicker} · R{state.turnIndex}/12
          </p>
          <div className="db-title-row">
            <h1 className={`db-outcome ${ending.tone}`}>{ending.title}</h1>
            <span className="db-review-title">{ending.reviewTitle}</span>
            {state.earlyEnd && <span className="db-early">早收束</span>}
          </div>
          <div className="db-summary">
            {ending.summary.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>

        <div
          className={`db-score ${outcome === 'defeat' ? 'is-defeat' : ''}`}
          data-testid="debrief-score"
        >
          {score === null ? (
            <div className="db-score-pending">
              <p className="db-pending-k">评分未写入</p>
              <p>归因尚未选择，总分与三维评分待定。</p>
              {onBack !== undefined && (
                <button className="db-btn db-btn-ink" type="button" onClick={onBack}>
                  回 R12 写归因
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="db-total">
                <span className="db-total-k">{outcome === 'defeat' ? '条件与代价分' : '总分'}</span>
                <ScoreTotal total={score.total} />
                <span className="db-total-d">/ 100</span>
                <span className="db-grade">等第 {score.grade || '—'}</span>
              </div>
              {outcome === 'defeat' && (
                <p className="db-defeat-banner" data-testid="defeat-score-banner">
                  胜负优先：败局不计入胜绩，此分仅统计筹备与损耗，可能高于惨胜。
                </p>
              )}
              <div className="db-dims">
                {SCORE_DIMENSIONS.map((dimension) => {
                  const value = score[dimension.key]
                  return (
                    <div className="db-dim" key={dimension.key}>
                      <span className="db-dim-label">{dimension.label}</span>
                      <span className="db-dim-value">
                        {value}
                        <em>/{dimension.max}</em>
                      </span>
                      <span className="db-dim-bar">
                        <i style={scoreWidth(value, dimension.max)} />
                      </span>
                      <span className="db-dim-note">{dimension.note}</span>
                    </div>
                  )
                })}
              </div>
              <p className="db-score-note">{scoreTotalNote(state)}</p>
            </>
          )}
        </div>

        <div className="db-actions">
          {onBack !== undefined && score !== null && (
            <button className="db-btn" type="button" onClick={onBack}>
              返回战报
            </button>
          )}
          <button
            className="db-btn"
            type="button"
            data-testid="scroll-to-whatif"
            onClick={scrollToWhatIf}
          >
            如果陈馀纳谏
          </button>
          <button
            className="db-btn"
            type="button"
            data-testid="debrief-export"
            onClick={() => downloadDebriefMarkdown(state)}
          >
            导出战报 (.md)
          </button>
          <button
            className="db-btn db-btn-zhu"
            type="button"
            data-testid="debrief-restart"
            onClick={onRestart}
          >
            重新开始
            <span className="db-btn-sub">回 R1</span>
          </button>
        </div>
      </header>

      <div
        className="db-tabs"
        role="tablist"
        aria-label="复盘章节"
        ref={tabsRef}
        onKeyDown={navigate}
      >
        {tabs.map((title, index) => (
          <button
            key={title}
            id={'db-tab-' + index}
            type="button"
            role="tab"
            aria-selected={tab === index}
            aria-controls={'db-view-' + index}
            tabIndex={tab === index ? 0 : -1}
            onClick={() => setTab(index)}
          >
            <span aria-hidden="true">{['壹', '贰', '叁', '肆'][index]}</span>
            {title}
          </button>
        ))}
      </div>
      <div {...panel(0)}>
        <div className="db-overview" aria-label="战局要点">
          {groups[0].rows.map((row) => (
            <div key={row.key} className={row.tone}>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>
        {attribution !== null && (
          <section className="db-attribution" data-testid="debrief-attribution">
            <div className="db-attr-head">
              <span className="db-attr-k">R12 · {outcome === 'defeat' ? '败因归因' : '归因'}</span>
              <h2>{ATTRIBUTION_REVIEW[attribution].title}</h2>
              <span className={`db-attr-flag ${match === true ? 'ok' : 'bad'}`}>
                {match === true ? '与日志相符' : '与日志不符'}
              </span>
            </div>
            <p className="db-attr-comment">{ATTRIBUTION_REVIEW[attribution].comment}</p>
            <p className="db-attr-note">{attributionNote(state)}</p>
          </section>
        )}

        <section className="db-verdict" data-testid="irreproducible">
          <div className="db-verdict-head">
            <p className="db-verdict-kicker">井陉战后记</p>
            <h2>{IRREPRODUCIBLE.title}</h2>
            <p className="db-verdict-eq">
              {IRREPRODUCIBLE.equation.map((token, index) =>
                token === '≠' ? (
                  <span className="db-neq" key={`${token}-${index}`}>
                    ≠
                  </span>
                ) : (
                  <span key={`${token}-${index}`}>{token}</span>
                ),
              )}
            </p>
          </div>
          <div className="db-verdict-items">
            {IRREPRODUCIBLE.items.map((item) => (
              <article key={item.label}>
                <h3>{item.label}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="db-closing">
          <blockquote>{CLOSING.text}</blockquote>
          <div>
            <cite>{CLOSING.source}</cite>
            <p className="db-closing-plain">{CLOSING.plain}</p>
            <p className="db-closing-layer">{CLOSING.layer}</p>
          </div>
        </section>
      </div>
      <div {...panel(1)}>
        <DebriefTimeline log={log} state={state} />
      </div>
      <div {...panel(2)}>
        <section className="db-panel db-cond" data-testid="debrief-conditions">
          <div className="db-panel-head">
            <h2>条件清单</h2>
            <span>四条件 / 代价线 / 位置</span>
          </div>
          <div className="db-cond-body">
            {groups.map((group) => (
              <div className="db-cond-group" key={group.key}>
                <div className="db-cond-group-head">
                  <h3>{group.title}</h3>
                  <span>{group.note}</span>
                </div>
                {group.rows.map((row) => (
                  <div
                    className={`db-cond-row ${row.tone}`}
                    key={row.key}
                    data-condition={row.key}
                    title={row.note}
                  >
                    <span className="db-dot" aria-hidden="true" />
                    <span className="db-cond-label">{row.label}</span>
                    <b className="db-cond-value">{row.value}</b>
                  </div>
                ))}
              </div>
            ))}

            <div className="db-analysis">
              <div className="db-hints" data-testid="debrief-hints">
                <div className="db-cond-group-head">
                  <h3>缺失条件提示</h3>
                  <span>{hints.length} 条</span>
                </div>
                {hints.map((hint) => (
                  <p className={`db-hint ${hint.tone}`} key={hint.key} data-hint={hint.key}>
                    <span className="db-hint-mark" aria-hidden="true" />
                    {hint.text}
                  </p>
                ))}
              </div>

              <div className="db-cond-legend">
                <p>
                  <b>读法</b> 四条件＝情报 2/2 · 赵军尽出 · 奇兵在营 · 夺营 · 全换旗。
                </p>
                <p>
                  代价线＝粮 &lt;15 · 气 &lt;30 · 轻骑损失 ≥50% · 放走主力。阵线 / 离营深度
                  只解释过程，不判胜负。
                </p>
              </div>

              <div className="db-rule-order">
                <p className="db-rule-title">既有判定顺序</p>
                <ol>
                  <li>硬失败锁：粮尽、溃散、奇兵被歼、R10 末未夺营 → 失败。</li>
                  <li>未夺营或赵军未溃散 → 失败。</li>
                  <li>四条件齐且代价线未踩 → 历史性胜利。</li>
                  <li>其余已成立 → 惨胜。</li>
                </ol>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div {...panel(3)}>
        <section className="db-panel db-quotes" data-testid="debrief-quotes">
          <div className="db-panel-head">
            <h2>史料与本局选择</h2>
            <span>史实 / 推断 / 推演 · 异文不合并</span>
          </div>
          <div className="db-quote-list">
            {quotes.map((quote) => (
              <article className="db-quote" key={quote.turn} data-quote-turn={quote.turn}>
                <div className="db-quote-head">
                  <span className="db-quote-tag">引</span>
                  <span className="db-quote-src">{quote.source}</span>
                  <span className="db-quote-turn">R{quote.turn}</span>
                </div>
                <blockquote>{quote.text}</blockquote>
                <p className="db-vs">本局 · {logActionLabel(state, log[quote.turn - 1])}</p>
                <div className="db-layers">
                  {parseLayeredNote(quote.note).map((layer, index) => (
                    <p className="db-layer" key={`${quote.turn}-${index}`}>
                      <span className={`db-layer-tag ${layer.tag ?? 'none'}`}>
                        {layer.tag === null ? '注' : `〔${layer.tag}〕`}
                      </span>
                      {layer.text}
                    </p>
                  ))}
                </div>
              </article>
            ))}
          </div>
          <p className="db-quote-legend">《孙子》与《史记》分别列出，保留原文差异。</p>
        </section>
        <section className="db-whatif" ref={whatIfRef} tabIndex={-1} data-testid="whatif-card">
          <div className="db-whatif-head">
            <div>
              <p className="db-whatif-kicker">另一种可能</p>
              <h2>{WHAT_IF.title}</h2>
            </div>
            <div className="db-whatif-badges">
              <span className="db-whatif-tag">{WHAT_IF.tag}</span>
              <span className="db-whatif-badge">{WHAT_IF.badge}</span>
            </div>
          </div>
          <p className="db-whatif-cond">{WHAT_IF.condition}</p>
          <ol className="db-whatif-chain">
            {WHAT_IF.chain.map((step, index) => (
              <li key={step}>
                <span className="db-step-no">{String(index + 1).padStart(2, '0')}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="db-whatif-foot">
            <p className="db-whatif-conclusion">{WHAT_IF.conclusion}</p>
            <p className="db-whatif-boundary">{WHAT_IF.boundary}</p>
            <p className="db-whatif-source">{WHAT_IF.sourceNote}</p>
          </div>
        </section>
      </div>
    </div>
  )
}
