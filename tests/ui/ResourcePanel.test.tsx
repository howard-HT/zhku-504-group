import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createInitialState } from '../../src/core/state'
import type { Event } from '../../src/core/types'
import { ResourcePanel } from '../../src/ui/ResourcePanel'

describe('ResourcePanel', () => {
  it('V2-05: marks morale <= 15 as 溃散 matching engine hard-fail boundary', () => {
    const base = createInitialState()
    const { rerender } = render(<ResourcePanel state={{ ...base, morale: 15 }} />)
    expect(screen.getByText('溃散')).toBeInTheDocument()

    rerender(<ResourcePanel state={{ ...base, morale: 16 }} />)
    expect(screen.queryByText('溃散')).not.toBeInTheDocument()
    expect(screen.getByText('低')).toBeInTheDocument()
  })

  it('V2-06: renders both hard and warning threshold ticks for supply (20/35) and morale (15/30)', () => {
    render(<ResourcePanel state={createInitialState()} />)
    expect(screen.getByTestId('supply-thresh-20')).toBeInTheDocument()
    expect(screen.getByTestId('supply-thresh-35')).toBeInTheDocument()
    expect(screen.getByTestId('morale-thresh-15')).toBeInTheDocument()
    expect(screen.getByTestId('morale-thresh-30')).toBeInTheDocument()
  })

  it('V2-11: renders net delta badges from lastEvents', () => {
    const events: Event[] = [
      {
        turnIndex: 1,
        phase: 'decision',
        field: 'supply',
        oldValue: 60,
        newValue: 56,
        reasonKey: 'ACT_SCOUT',
      },
      {
        turnIndex: 1,
        phase: 'decision',
        field: 'supply',
        oldValue: 56,
        newValue: 54,
        reasonKey: 'MOD_MAINTENANCE',
      },
      {
        turnIndex: 1,
        phase: 'decision',
        field: 'intel',
        oldValue: 0,
        newValue: 1,
        reasonKey: 'ACT_SCOUT',
      },
    ]
    render(<ResourcePanel state={createInitialState()} lastEvents={events} />)
    expect(screen.getByTestId('delta-supply')).toHaveTextContent('−6')
    expect(screen.getByTestId('delta-intel')).toHaveTextContent('+1')
  })
})
