import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { applyAction } from '../../src/core/reducer'
import { beginTurn, createInitialState } from '../../src/core/state'
import type { ActionId } from '../../src/core/types'
import { formatDebriefMarkdown } from '../../src/ui/debriefExport'
import { DebriefPage } from '../../src/ui/DebriefPage'

function runPath(actions: readonly ActionId[]) {
  let state = beginTurn(createInitialState()).state
  for (const id of actions) {
    state = beginTurn(applyAction(state, { id, turnIndex: state.turnIndex }).state).state
  }
  return state
}

describe('DebriefPage & Markdown export', () => {
  const preview = runPath([
    'A1-SCOUT',
    'A2-NOSCOUT',
    'A3-STEADY',
    'A4-TERRAIN',
    'A5-PROVOKE',
    'A6-WAIT',
    'S-HOLD',
    'S-HOLD',
    'S-NIGHT-IGNORE',
    'S-HOLD',
  ])

  it('supports keyboard navigation, an early-end replay, and the return to attribution', () => {
    const back = vi.fn()
    render(<DebriefPage state={preview} onRestart={vi.fn()} onBack={back} />)
    const first = screen.getByRole('tab', { name: '战局总览' })
    expect(first).toHaveFocus()
    expect(screen.getByTestId('debrief-log')).not.toBeVisible()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    const replay = within(screen.getByRole('tabpanel', { name: '十二回合' }))
    expect(replay.getByText('粮草').parentElement).toHaveTextContent('60 → 54')
    fireEvent.click(replay.getByText('下一回合'))
    expect(replay.getByText('粮草').parentElement).toHaveTextContent('54 →')
    fireEvent.click(replay.getByText('R11'))
    expect(replay.getByRole('button', { name: /R11.*早收束/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(replay.queryByText('粮草')).toBeNull()
    fireEvent.click(replay.getByText('R12'))
    expect(replay.getByRole('button', { name: /R12.*归因待写/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: '胜负分析' }))
    expect(screen.getByTestId('debrief-hints')).toBeVisible()
    fireEvent.click(screen.getByTestId('scroll-to-whatif'))
    expect(screen.getByRole('tab', { name: '史实对照' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('whatif-card')).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: '回 R12 写归因' }))
    expect(back).toHaveBeenCalledOnce()
  })

  it('V2-09: renders defeat visual banner, scroll anchor, export button, and valid Markdown', () => {
    const defeatState = runPath([
      'A1-FEINT',
      'A2-NOSCOUT',
      'A3-STEADY',
      'A4-TERRAIN',
      'A5-PROVOKE',
      'A6-WAIT',
      'S-HOLD',
      'S-HOLD',
      'S-NIGHT-IGNORE',
      'S-HOLD',
      'A12-FORESIGHT',
    ])

    render(<DebriefPage state={defeatState} onRestart={vi.fn()} />)
    expect(screen.getByTestId('defeat-score-banner')).toHaveTextContent('胜负优先')
    expect(screen.getByTestId('scroll-to-whatif')).toBeInTheDocument()
    expect(screen.getByTestId('debrief-export')).toBeInTheDocument()

    const md = formatDebriefMarkdown(defeatState)
    expect(md).toContain('# 背水之前 · 井陉之战复盘战报')
    expect(md).toContain('败局不计入胜绩')
    expect(md).toContain('## 条件清单')
    expect(md).toContain('## 十二回合决策日志')
    expect(md).toContain('**R01**')
  })
})
