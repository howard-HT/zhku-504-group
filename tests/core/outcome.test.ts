import { describe, expect, it } from 'vitest'
import {
  attributionConsistent,
  cavalryLossRate,
  checkHardFail,
  costHit,
  entersR11,
  fourConditionsMet,
  resolveAttribution,
  resolveBattleOutcome,
  resolveR11,
} from '../../src/core/outcome'
import { applyAction } from '../../src/core/reducer'
import { scoreRun } from '../../src/core/score'
import { beginTurn, updateState, writeField, type StatePatch } from '../../src/core/state'
import type { GameState } from '../../src/core/types'
import { action, expectActionError, mergePatch, stateAt } from './support'

const HISTORICAL_PATCH: StatePatch = {
  supply: 22,
  morale: 55,
  intel: 2,
  zhaoSortie: 'full',
  arriveEarly: true,
  hanMain: {
    formation: '背水',
    noRetreat: false,
    zone: 'bank',
    engaged: true,
    lineHeld: true,
    strength: 3,
  },
  hanCavalry: { committed: true, strength: 3, zone: 'camp', status: 'intact' },
  zhaoMain: { engaged: true, routed: true, zone: 'bank', committed: true, strength: 2 },
  zhaoCamp: { captured: true, flag: 'full', guard: 1 },
}

function historicalState(patch: StatePatch = {}): GameState {
  return stateAt(11, mergePatch(HISTORICAL_PATCH, patch))
}

function attributable(): GameState {
  return stateAt(
    12,
    mergePatch(HISTORICAL_PATCH, { phase: 'attribution', battleOutcome: 'historical' }),
  )
}

describe('checkHardFail', () => {
  it('reports supply, rout and cavalry locks', () => {
    expect(checkHardFail(stateAt(5, { supply: 0 }))).toBe('supply')
    expect(checkHardFail(stateAt(5, { morale: 15 }))).toBe('rout')
    expect(checkHardFail(stateAt(5, { hanCavalry: { status: 'destroyed', strength: 0 } }))).toBe(
      'cavalry',
    )
    expect(checkHardFail(stateAt(5, { supply: 1, morale: 16 }))).toBeNull()
  })

  it('uses the turnIndex > 10 camp deadline, not >= 10', () => {
    const at10 = stateAt(10, { zhaoSortie: 'partial', zhaoCamp: { captured: false } })
    expect(checkHardFail(at10)).toBeNull()
    expect(checkHardFail(at10, 11)).toBe('camp')

    const captured = stateAt(11, { zhaoSortie: 'full', zhaoCamp: { captured: true, guard: 1 } })
    expect(checkHardFail(captured)).toBeNull()
    expect(entersR11(captured)).toBe(true)
    expect(entersR11(at10)).toBe(false)
  })
})

describe('resolveBattleOutcome O1-O6', () => {
  it('O1: a locked failure is always a defeat', () => {
    const state = historicalState({ failureLocked: 'camp' })
    expect(resolveBattleOutcome(state)).toBe('defeat')
  })

  it('O2: no captured camp is a defeat', () => {
    const state = updateState(
      historicalState(),
      { zhaoCamp: { captured: false, flag: 'none' } },
      'TEST',
    ).state
    expect(resolveBattleOutcome(state)).toBe('defeat')
  })

  it('O3: no rout is a defeat', () => {
    const state = writeField(historicalState(), 'zhaoMain.routed', false, 'TEST').state
    expect(resolveBattleOutcome(state)).toBe('defeat')
  })

  it('O4: four conditions with no cost hit is historical', () => {
    expect(fourConditionsMet(historicalState())).toBe(true)
    expect(costHit(historicalState())).toBe(false)
    expect(resolveBattleOutcome(historicalState())).toBe('historical')
  })

  it('O5: four conditions with a cost hit is pyrrhic', () => {
    expect(resolveBattleOutcome(historicalState({ supply: 10 }))).toBe('pyrrhic')
    expect(resolveBattleOutcome(historicalState({ morale: 29 }))).toBe('pyrrhic')
    expect(
      resolveBattleOutcome(
        historicalState({ hanCavalry: { committed: true, strength: 1 } }),
      ),
    ).toBe('pyrrhic')
  })

  it('O6: routed but incomplete conditions is pyrrhic', () => {
    const state = writeField(historicalState(), 'zhaoCamp.flag', 'partial', 'TEST').state
    expect(fourConditionsMet(state)).toBe(false)
    expect(resolveBattleOutcome(state)).toBe('pyrrhic')
  })

  it('keeps backwater out of the win conditions', () => {
    const noRetreat = historicalState({
      failureLocked: 'camp',
      zhaoCamp: { captured: false, flag: 'none' },
      hanMain: {
        formation: '背水',
        noRetreat: true,
        engaged: true,
        lineHeld: false,
        strength: 2,
      },
    })
    expect(resolveBattleOutcome(noRetreat)).toBe('defeat')

    const noBackwater = historicalState({
      hanMain: {
        formation: '据险',
        noRetreat: false,
        engaged: true,
        lineHeld: true,
        strength: 3,
      },
    })
    expect(resolveBattleOutcome(noBackwater)).toBe('historical')
  })

  it('computes the cavalry loss rate used by the cost line', () => {
    expect(cavalryLossRate(historicalState())).toBe(0)
    expect(
      cavalryLossRate(historicalState({ hanCavalry: { committed: true, strength: 2 } })),
    ).toBeCloseTo(1 / 3)
    expect(
      cavalryLossRate(
        historicalState({ hanCavalry: { committed: true, strength: 0, status: 'destroyed' } }),
      ),
    ).toBe(1)
  })
})

describe('R11 settlement', () => {
  const AT_R11: StatePatch = {
    intel: 2,
    zhaoSortie: 'full',
    supply: 40,
    morale: 55,
    hanMain: {
      formation: '背水',
      noRetreat: false,
      engaged: true,
      lineHeld: true,
      strength: 3,
    },
    hanCavalry: { committed: true, strength: 3, zone: 'camp', status: 'intact' },
    zhaoMain: { engaged: true, routed: false, zone: 'bank', committed: true, strength: 2 },
    zhaoCamp: { captured: true, flag: 'full', guard: 1 },
  }

  function atR11(patch: StatePatch = {}): GameState {
    return stateAt(11, mergePatch(AT_R11, patch))
  }

  it('writes routed, escaped and the outcome in one activation', () => {
    const gap = resolveR11(
      atR11({ zhaoCamp: { captured: true, flag: 'partial', guard: 1 } }),
      'A11-GAP',
      3,
    ).state
    expect(gap.zhaoMain.routed).toBe(true)
    expect(gap.zhaoMain.escaped).toBe(true)
    expect(gap.battleOutcome).toBe('pyrrhic')

    const pincer = resolveR11(atR11(), 'A11-PINCER', 2).state
    expect(pincer.zhaoMain.routed).toBe(true)
    expect(pincer.zhaoMain.escaped).toBe(false)
    expect(pincer.battleOutcome).toBe('historical')
  })

  it('turns a pursue against a full Zhao army into a last stand defeat', () => {
    const state = resolveR11(
      atR11({ zhaoMain: { engaged: true, strength: 4 } }),
      'A11-PURSUE',
      3,
    ).state
    expect(state.zhaoMain.routed).toBe(false)
    expect(state.battleOutcome).toBe('defeat')
    expect(state.log.map((event) => event.reasonKey)).toContain('ZHAO_LAST_STAND')
  })

  it('turns a pincer against four-plus Zhao strength into a collision defeat', () => {
    const state = resolveR11(
      atR11({ zhaoMain: { engaged: true, strength: 4 } }),
      'A11-PINCER',
      4,
    ).state
    expect(state.zhaoMain.routed).toBe(false)
    expect(state.battleOutcome).toBe('defeat')
  })
})

describe('R12 attribution and isolation', () => {
  const BATTLE_FIELDS = [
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
    'flagCap',
    'zhaoTurnedEarly',
  ] as const

  it('writes reportAttribution and score only, leaving every battle field equal', () => {
    const before = attributable()
    expect(before.turnIndex).toBe(12)
    expect(before.phase).toBe('attribution')

    const result = applyAction(before, action('A12-FORESIGHT', 12))
    for (const field of BATTLE_FIELDS) {
      expect(result.state[field]).toEqual(before[field])
    }
    expect(result.state.reportAttribution).toBe('foresight')
    expect(result.state.score).toEqual({
      prepare: 40,
      cost: 30,
      attribution: 25,
      total: 95,
      grade: '甲',
    })
    expect(
      result.events.every(
        (event) =>
          event.field === 'note' ||
          event.field === 'reportAttribution' ||
          event.field === 'score',
      ),
    ).toBe(true)
  })

  it('rejects a second attribution and non-attribution actions', () => {
    const done = applyAction(attributable(), action('A12-FORESIGHT', 12)).state
    expectActionError(
      () => applyAction(done, action('A12-CAVALRY', 12)),
      'attribution-already-recorded',
    )
    expectActionError(() => applyAction(done, action('A1-MARCH', 12)), 'attribution-only-r12')
    expectActionError(
      () => applyAction(beginTurn(stateAt(1)).state, action('A12-BACKWATER', 1)),
      'attribution-before-r12',
    )
  })

  it('flags a contradiction without changing the result', () => {
    const before = attributable()
    const claimed = resolveAttribution(before, 'A12-BACKWATER')
    expect(claimed.state.reportAttribution).toBe('backwater')
    expect(claimed.state.battleOutcome).toBe('historical')
    expect(claimed.state.log.map((event) => event.reasonKey)).toContain('ATTR_CONTRADICTION')
    expect(scoreRun(claimed.state).attribution).toBe(4)
  })

  it('detects which claims the log supports', () => {
    const state = attributable()
    expect(attributionConsistent(state, 'foresight')).toBe(true)
    expect(attributionConsistent(state, 'backwater')).toBe(false)
    expect(attributionConsistent(state, 'cavalry')).toBe(true)
  })

  it('requires a resolved battle before attribution', () => {
    const unresolved = stateAt(12, { phase: 'attribution' })
    expectActionError(
      () => applyAction(unresolved, action('A12-FORESIGHT', 12)),
      'attribution-no-outcome',
    )
  })
})
