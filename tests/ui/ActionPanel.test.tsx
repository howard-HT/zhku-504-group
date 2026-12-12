import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { availableActionIds } from '../../src/core/actions'
import { beginTurn, createInitialState } from '../../src/core/state'
import { ActionPanel } from '../../src/ui/ActionPanel'
import { CampTierPanel } from '../../src/ui/CampTierPanel'
import { LockedPanel } from '../../src/ui/LockedPanel'
import { Masthead } from '../../src/ui/Masthead'

describe('ActionPanel & CampTierPanel', () => {
  it('keeps locked orders folded and clears their open state each turn', () => {
    const state = beginTurn(createInitialState()).state
    const { rerender } = render(<LockedPanel state={state} available={availableActionIds(state)} />)
    const panel = screen.getByTestId('locked-panel')
    expect(panel).not.toHaveAttribute('open')
    fireEvent.click(screen.getByText(/不可用军令/))
    expect(panel).toHaveAttribute('open')
    expect(screen.getByTestId('locked-A2-INTERCEPT')).toHaveTextContent('R2 才可用')
    const next = { ...state, turnIndex: 2 }
    rerender(<LockedPanel state={next} available={availableActionIds(next)} />)
    expect(screen.getByTestId('locked-panel')).not.toHaveAttribute('open')
  })

  it('keeps all twelve steps and adapts the prompt to the actual battle branch', () => {
    const state = { ...createInitialState(), turnIndex: 9, siegeBranch: true }
    const { rerender } = render(<Masthead state={state} />)
    expect(screen.getByRole('group').querySelectorAll('.t')).toHaveLength(12)
    expect(screen.getByText('9')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText('粮道告急，如何应对？')).toBeInTheDocument()
    rerender(<Masthead state={{ ...state, turnIndex: 12, battleOutcome: 'defeat' }} />)
    expect(screen.getByText('12')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText(/哪一种归因/)).toBeInTheDocument()
    expect(screen.queryByText(/胜利/)).not.toBeInTheDocument()
  })

  it('resets the card scroll position on the next turn', () => {
    const base = createInitialState()
    const props = { error: null, onChoose: vi.fn(), onRestart: vi.fn() }
    const { container, rerender } = render(
      <ActionPanel {...props} state={base} available={['A1-SCOUT']} />,
    )
    const deck = container.querySelector('.acts')!
    deck.scrollTop = 120
    rerender(
      <ActionPanel {...props} state={{ ...base, turnIndex: 2 }} available={['A2-INTERCEPT']} />,
    )
    expect(container.querySelector('.acts')!.scrollTop).toBe(0)
  })

  it('V2-07: displays dynamic context hints for R3 columnMoving and R10 S-STORM', () => {
    const base = createInitialState()
    const { rerender } = render(
      <ActionPanel
        state={{ ...base, turnIndex: 3, columnMoving: true }}
        available={['A3-RUSH', 'A3-STEADY', 'A3-SPLIT']}
        error={null}
        onChoose={vi.fn()}
        onRestart={vi.fn()}
      />,
    )
    expect(screen.getByTestId('action-hint-A3-RUSH')).toHaveTextContent('实付粮 −4')
    expect(screen.getByTestId('action-hint-A3-STEADY')).toHaveTextContent('实付粮 0')

    rerender(
      <ActionPanel
        state={{
          ...base,
          turnIndex: 10,
          siegeBranch: true,
          zhaoCamp: { ...base.zhaoCamp, guard: 2 },
        }}
        available={['S-HOLD', 'S-STORM']}
        error={null}
        onChoose={vi.fn()}
        onRestart={vi.fn()}
      />,
    )
    expect(screen.getByTestId('action-hint-S-STORM')).toHaveTextContent('当前守备 2')
    expect(screen.getByTestId('action-hint-S-STORM')).toHaveTextContent('强攻可成')

    rerender(
      <ActionPanel
        state={{
          ...base,
          turnIndex: 10,
          siegeBranch: true,
          zhaoCamp: { ...base.zhaoCamp, guard: 3 },
        }}
        available={['S-HOLD', 'S-STORM']}
        error={null}
        onChoose={vi.fn()}
        onRestart={vi.fn()}
      />,
    )
    expect(screen.getByTestId('action-hint-S-STORM')).toHaveTextContent('当前守备 3')
    expect(screen.getByTestId('action-hint-S-STORM')).toHaveTextContent('强攻必败')
  })

  it('V2-08: disambiguates tier rank labels from camp guard count in CampTierPanel', () => {
    const base = createInitialState()
    render(
      <CampTierPanel
        state={{
          ...base,
          zhaoSortie: 'full',
          zhaoCamp: { ...base.zhaoCamp, guard: 1 },
        }}
      />,
    )
    expect(screen.getByText('一档·空壁')).toBeInTheDocument()
    expect(screen.getByText('四档·半空')).toBeInTheDocument()
    expect(screen.getByText('九档·坚守')).toBeInTheDocument()
    expect(screen.getByText(/营内守军/)).toHaveTextContent('营内守军1')
  })
})
