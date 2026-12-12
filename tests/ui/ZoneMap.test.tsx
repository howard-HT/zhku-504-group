import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'
import { ZoneMap } from '../../src/map/ZoneMap'

function stateWith(overrides: Partial<GameState>): GameState {
  return { ...createInitialState(), ...overrides }
}

describe('ZoneMap', () => {
  it('preserves keyboard terrain hints when the pointer leaves another zone', () => {
    const { container } = render(<ZoneMap state={createInitialState()} />)
    const bank = container.querySelector('[data-zone="bank"]')!
    const hills = container.querySelector('[data-zone="hills"]')!
    expect(container.querySelectorAll('[data-zone][tabindex="0"]')).toHaveLength(5)
    fireEvent.focus(bank)
    expect(screen.getByTestId('map-zone-tip')).toHaveTextContent('背水岸')
    fireEvent.mouseEnter(hills)
    expect(screen.getByTestId('map-zone-tip')).toHaveTextContent('山后')
    fireEvent.mouseLeave(hills)
    expect(screen.getByTestId('map-zone-tip')).toHaveTextContent('背水岸')
    fireEvent.blur(bank)
    expect(screen.queryByTestId('map-zone-tip')).toBeNull()
  })

  it('moves the original pieces and updates their labels as the battle progresses', () => {
    const state = createInitialState()
    const { container, rerender } = render(<ZoneMap state={state} />)
    const pieces = Array.from(container.querySelectorAll<SVGGElement>('.map-piece'))
    expect(pieces).toHaveLength(3)
    const before = pieces.map((piece) => piece.style.transform)
    rerender(
      <ZoneMap
        state={{
          ...state,
          hanMain: { ...state.hanMain, zone: 'bank', formation: '半背水', engaged: true },
          hanCavalry: { ...state.hanCavalry, zone: 'camp', committed: true },
          zhaoMain: { ...state.zhaoMain, zone: 'bank', routed: true },
        }}
      />,
    )
    pieces.forEach((piece, index) => {
      expect(piece).toBeInTheDocument()
      expect(piece.style.transform).not.toBe(before[index])
    })
    expect(container.querySelector('[data-unit="han-main"]')).toHaveTextContent('半背水阵 · 接战')
    expect(container.querySelector('[data-unit="han-cavalry"]')).toHaveTextContent('入营')
    expect(container.querySelector('[data-unit="zhao-main"]')).toHaveTextContent('已溃')
  })

  it('places depth indicator cy in order [152, 180, 208] for depth 0, 1, 2', () => {
    const expected: ReadonlyArray<readonly [0 | 1 | 2, string]> = [
      [0, '152'],
      [1, '180'],
      [2, '208'],
    ]

    for (const [depth, cy] of expected) {
      const base = createInitialState()
      const state = stateWith({
        zhaoMain: { ...base.zhaoMain, zone: 'bank', depth },
      })
      const { unmount } = render(<ZoneMap state={state} />)
      const indicator = screen.getByTestId('depth-indicator')
      expect(indicator.getAttribute('cy')).toBe(cy)
      unmount()
    }
  })

  it('distinguishes captured-without-flag from partial and full Han flags', () => {
    const base = createInitialState()

    // R9 captured, R10 flag not yet planted
    const capturedNoFlag = stateWith({
      zhaoCamp: { ...base.zhaoCamp, captured: true, flag: 'none' },
    })
    const { rerender } = render(<ZoneMap state={capturedNoFlag} />)
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('旗台 · 待换旗')
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('已夺营 · 旗未换')
    expect(screen.getByTestId('camp-flag-tower')).not.toHaveTextContent('全换汉帜')

    // Partial flag
    const partialFlag = stateWith({
      zhaoCamp: { ...base.zhaoCamp, captured: true, flag: 'partial' },
    })
    rerender(<ZoneMap state={partialFlag} />)
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('旗台 · 半汉帜')
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('已换半旗')

    // Full flag
    const fullFlag = stateWith({
      zhaoCamp: { ...base.zhaoCamp, captured: true, flag: 'full' },
    })
    rerender(<ZoneMap state={fullFlag} />)
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('旗台 · 汉帜')
    expect(screen.getByTestId('camp-flag-tower')).toHaveTextContent('全换汉帜')
  })

  it('uses localized Chinese zone names in svg aria-label', () => {
    const state = createInitialState()
    render(<ZoneMap state={state} />)
    const svg = screen.getByRole('img')
    const label = svg.getAttribute('aria-label') ?? ''
    expect(label).toContain('汉军主力在道外')
    expect(label).toContain('汉军轻骑在山后')
    expect(label).toContain('赵军主力在赵营旗台')
    expect(label).not.toMatch(/approach|pass|bank|hills|camp/)
  })
})
