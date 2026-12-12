import { describe, expect, it } from 'vitest'
import {
  applyAction,
  legalActions,
  resolveActionEffects,
} from '../../src/core/reducer'
import { beginTurn, createInitialState, updateState } from '../../src/core/state'
import { TOTAL_TURNS, type ActionId, type GameState } from '../../src/core/types'
import { action, expectActionError, play } from './support'

const TV3_UNTIL_FAILURE: ActionId[] = [
  'A1-MARCH',
  'A2-NOSCOUT',
  'A3-STEADY',
  'A4-BACKWATER',
  'A5-HIDEBANNER',
  'A6-WAIT',
  'A7-HOLD',
  'A8-COMMIT-NOW',
  'A9-FLAGTOWER',
]

function started(): GameState {
  return beginTurn(createInitialState()).state
}

describe('applyAction dispatch', () => {
  it('runs action effects, maintenance and the turn advance in order', () => {
    const result = applyAction(started(), action('A1-SCOUT', 1))

    expect(result.state.turnIndex).toBe(2)
    expect(result.state.phase).toBe('brief')
    expect(result.state.supply).toBe(54)
    expect(result.state.intel).toBe(1)
    expect(result.state.intelSources).toEqual(['scout'])
    expect(result.events.map((event) => event.field)).toEqual([
      'supply',
      'intel',
      'intelSources',
      'note',
      'supply',
      'phase',
      'turnIndex',
    ])
    expect(result.events.map((event) => event.reasonKey)).toEqual([
      'ACT_SCOUT',
      'ACT_SCOUT',
      'ACT_SCOUT',
      'INTEL_SOURCE_SCOUT',
      'MOD_MAINTENANCE',
      'MOD_TURN_ADVANCE',
      'MOD_TURN_ADVANCE',
    ])
    expect(result.state.log.map((event) => event.reasonKey)).toContain('INTEL_SOURCE_SCOUT')
  })

  it('applies the column-moving row without moving the turn twice', () => {
    const result = applyAction(started(), action('A1-MARCH', 1))
    expect(result.state.supply).toBe(55)
    expect(result.state.columnMoving).toBe(true)
    expect(result.state.turnIndex).toBe(2)
    expect(result.state.log.map((event) => event.reasonKey)).toContain('ACT_MARCH')
  })

  it('resolves one action per turn and never fakes an unavailable one', () => {
    const state = started()
    expect(legalActions(state)).toEqual(['A1-MARCH', 'A1-SCOUT', 'A1-FEINT'])
    expectActionError(
      () => applyAction(state, action('A2-INTERCEPT', 1)),
      'action-unavailable',
    )
    expectActionError(() => applyAction(state, action('NOPE' as ActionId, 1)), 'unknown-action')
    expectActionError(() => applyAction(state, action('A1-MARCH', 2)), 'turn-mismatch')
  })

  it('rejects actions after the game has ended', () => {
    const ended = updateState(createInitialState(), { phase: 'ended' }, 'TEST_ENDED').state
    expectActionError(() => applyAction(ended, action('A1-MARCH', 1)), 'game-ended')
  })
})

describe('attribution window', () => {
  const attributed = (): GameState => {
    const before = play(TV3_UNTIL_FAILURE)
    expect(before.turnIndex).toBe(TOTAL_TURNS)
    return applyAction(before, action('A12-CAVALRY', 12)).state
  }

  it('rejects attribution before R12 and non-attribution at R12', () => {
    expectActionError(
      () => applyAction(started(), action('A12-BACKWATER', 1)),
      'attribution-before-r12',
    )
    const before = play(TV3_UNTIL_FAILURE)
    expectActionError(
      () => applyAction(before, action('A1-MARCH', 12)),
      'attribution-only-r12',
    )
  })

  it('writes only reportAttribution and score', () => {
    const before = play(TV3_UNTIL_FAILURE)
    const result = applyAction(before, action('A12-CAVALRY', 12))

    for (const field of [
      'supply',
      'morale',
      'intel',
      'zhaoConfidence',
      'hanMain',
      'hanCavalry',
      'zhaoMain',
      'zhaoCamp',
      'battleOutcome',
      'failureLocked',
    ] as const) {
      expect(result.state[field]).toEqual(before[field])
    }
    expect(result.state.reportAttribution).toBe('cavalry')
    expect(result.state.score).not.toBeNull()
    expect(result.state.turnIndex).toBe(12)
  })

  it('never accepts a second attribution', () => {
    const done = attributed()
    expectActionError(
      () => applyAction(done, action('A12-BACKWATER', 12)),
      'attribution-already-recorded',
    )
  })
})

describe('early failure handling', () => {
  it('jumps straight to R12 attribution without an R11 round', () => {
    const state = play(TV3_UNTIL_FAILURE)
    expect(state.battleOutcome).toBe('defeat')
    expect(state.failureLocked).toBe('cavalry')
    expect(state.turnIndex).toBe(TOTAL_TURNS)
    expect(state.earlyEnd).toBe(true)
    expect(state.phase).toBe('attribution')
    expect(state.log.some((event) => event.turnIndex === 10)).toBe(false)
    expect(legalActions(state)).toEqual([
      'A12-BACKWATER',
      'A12-CAVALRY',
      'A12-FORESIGHT',
    ])
  })

  it('skips R11 when the R10 camp deadline is missed', () => {
    const state = play([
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
    ])
    expect(state.turnIndex).toBe(12)
    expect(state.failureLocked).toBe('camp')
    expect(state.battleOutcome).toBe('defeat')
    expect(state.log.some((event) => event.turnIndex === 11)).toBe(false)
  })

  it('does not lock camp when R10 captures', () => {
    const state = play([
      'A1-FEINT',
      'A2-NOSCOUT',
      'A3-STEADY',
      'A4-TERRAIN',
      'A5-PROVOKE',
      'A6-WAIT',
      'S-HOLD',
      'S-BURN',
      'S-NIGHT-IGNORE',
      'S-STORM',
    ])
    expect(state.turnIndex).toBe(11)
    expect(state.failureLocked).toBeNull()
    expect(state.battleOutcome).toBeNull()
    expect(state.zhaoCamp.captured).toBe(true)
  })
})

describe('determinism and the T10 helpers', () => {
  it('is deterministic for the same state and action', () => {
    const first = applyAction(started(), action('A1-MARCH', 1))
    const second = applyAction(started(), action('A1-MARCH', 1))
    expect(first.state).toEqual(second.state)
    expect(first.events).toEqual(second.events)
  })

  it('exposes action effects separately from the turn wrapper', () => {
    const effects = resolveActionEffects(started(), action('A1-SCOUT', 1))
    expect(effects.state.supply).toBe(56)
    expect(effects.state.turnIndex).toBe(1)
    expect(effects.events.map((event) => event.reasonKey)).toEqual([
      'ACT_SCOUT',
      'ACT_SCOUT',
      'ACT_SCOUT',
      'INTEL_SOURCE_SCOUT',
    ])
  })

  it('keeps the persisted state valid at every reachable turn', () => {
    for (const ids of [
      ['A1-MARCH', 'A2-NOSCOUT', 'A3-STEADY', 'A4-BACKWATER', 'A5-WEAKNESS'],
    ] as ActionId[][]) {
      const state = play(ids)
      expect(state.turnIndex).toBe(ids.length + 1)
      expect(state.version).toBe(1)
    }
  })
})
