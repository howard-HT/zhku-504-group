import type { GameState } from '../core/types'
import { OUTCOME_LABEL } from './status'
import { SEGMENTS, turnCopyOf } from './turnCopy'

interface MastheadProps {
  readonly state: GameState
}

function currentBrief(state: GameState) {
  const copy = turnCopyOf(state.turnIndex)
  if (state.battleOutcome !== null) {
    return {
      title: OUTCOME_LABEL[state.battleOutcome],
      question: '对照战报，哪一种归因最符合这场战局？',
    }
  }
  if (state.siegeBranch && state.turnIndex >= 7 && state.turnIndex <= 10) {
    return {
      title: '赵军坚守',
      question:
        state.turnIndex === 9 ? '粮道告急，如何应对？' : '赵军仍在营中，如何应对眼前的僵局？',
    }
  }
  if (state.turnIndex === 10 && !state.zhaoCamp.captured) {
    return { title: '营垒未下', question: '夺营尚未成功，下一步如何行动？' }
  }
  if (state.turnIndex === 11) {
    return { title: '井陉决战', question: copy.question }
  }
  return copy
}

export function Masthead({ state }: MastheadProps) {
  const turn = state.turnIndex
  const brief = currentBrief(state)

  return (
    <header className="masthead">
      <div className="seal" aria-hidden="true">
        <span>淮</span>
        <span>阴</span>
        <span>侯</span>
        <span>印</span>
      </div>
      <div className="titleblock">
        <h1>背水之前</h1>
        <p className="sub">汉三年十月 · 井陉之战</p>
      </div>
      <div className="turn-brief" aria-live="polite">
        <h2>
          <span>第 {turn} 回合</span>
          {brief.title}
        </h2>
        <p>{brief.question}</p>
      </div>
      <div className="turns" role="group" aria-label={`十二回合刻度，当前第 ${turn} 回合`}>
        {SEGMENTS.map(({ segment, range }) => {
          const [start, end = start] = range.split('–').map(Number)
          return (
            <div className="turn-group" key={segment}>
              <span className="turn-seg">{segment}</span>
              <div className="ticks">
                {Array.from({ length: end - start + 1 }, (_, index) => {
                  const value = start + index
                  return (
                    <span
                      key={value}
                      className={value < turn ? 't done' : value === turn ? 't cur' : 't'}
                      aria-current={value === turn ? 'step' : undefined}
                    >
                      {value}
                    </span>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </header>
  )
}
