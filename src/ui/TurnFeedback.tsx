import { useEffect } from 'react'
import type { GameState } from '../core/types'
import { formationLabel, OUTCOME_LABEL } from './status'

export function headlineFor(before: GameState, after: GameState): string | null {
  if (!before.battleOutcome && after.battleOutcome) {
    return '战局已定 · ' + OUTCOME_LABEL[after.battleOutcome]
  }
  if (!before.zhaoCamp.retaken && after.zhaoCamp.retaken) return '赵军回救 · 营壁易手'
  if (before.zhaoCamp.flag !== 'full' && after.zhaoCamp.flag === 'full')
    return '拔旗易帜 · 汉帜遍营'
  if (!before.zhaoCamp.captured && after.zhaoCamp.captured) return '奇兵入营 · 赵壁已夺'
  if (before.zhaoSortie === null && after.zhaoSortie !== null) {
    return {
      none: '赵军坚守 · 营门未开',
      partial: '赵军出营 · 营壁半空',
      full: '赵军尽出 · 营壁已空',
    }[after.zhaoSortie]
  }
  if (!before.hanMain.formation && after.hanMain.formation) {
    return '汉军列阵 · ' + formationLabel(after)
  }
  return null
}

export interface Feedback {
  turn: number
  action: string
  headline: string | null
}

export function TurnFeedback({ entry, onDone }: { entry: Feedback; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, entry.headline ? 1800 : 720)
    const skip = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDone()
    }
    window.addEventListener('keydown', skip)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', skip)
    }
  }, [entry, onDone])

  return (
    <div
      className={entry.headline ? 'turn-curtain bulletin' : 'turn-curtain'}
      data-testid="turn-feedback"
    >
      <button type="button" className="turn-scroll" onClick={onDone} autoFocus>
        <span className="turn-mark" aria-hidden="true">
          {entry.headline ? '报' : '令'}
        </span>
        <span role="status">
          <small>
            第 {entry.turn} 回合 · {entry.headline ? entry.action : '军令已下'}
          </small>
          <strong>{entry.headline ?? entry.action}</strong>
        </span>
        <span className="turn-skip">跳过 · Esc</span>
      </button>
    </div>
  )
}
