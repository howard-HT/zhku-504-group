import { describe, expect, it } from 'vitest'
import { scoreRun } from '../../src/core/score'
import type { StatePatch } from '../../src/core/state'
import { mergePatch, stateAt } from './support'

const HISTORICAL: StatePatch = {
  supply: 20,
  morale: 51,
  intel: 2,
  zhaoSortie: 'full',
  arriveEarly: true,
  hanMain: {
    formation: '背水',
    noRetreat: true,
    zone: 'bank',
    engaged: true,
    lineHeld: true,
    strength: 3,
  },
  hanCavalry: { committed: true, strength: 3, zone: 'camp', status: 'intact' },
  zhaoMain: { engaged: true, routed: true, zone: 'bank', committed: true, strength: 2 },
  zhaoCamp: { captured: true, flag: 'full', guard: 1 },
}

function scoreWith(patch: StatePatch = {}): ReturnType<typeof scoreRun> {
  return scoreRun(stateAt(12, mergePatch(HISTORICAL, patch)))
}

describe('scoreRun', () => {
  it('reproduces the 95-point historical baseline', () => {
    const score = scoreWith({ reportAttribution: 'foresight' })
    expect(score).toEqual({ prepare: 40, cost: 30, attribution: 25, total: 95, grade: '甲' })
  })

  it('reproduces the 54-point pyrrhic baseline', () => {
    const score = scoreWith({
      intel: 0,
      zhaoSortie: 'partial',
      hanCavalry: { committed: true, strength: 2 },
      zhaoCamp: { captured: true, flag: 'partial', guard: 2 },
      supply: 26,
      morale: 46,
      reportAttribution: 'foresight',
    })
    expect(score).toEqual({ prepare: 18, cost: 26, attribution: 10, total: 54, grade: '丁' })
  })

  it('scores each prepare component', () => {
    expect(scoreWith({ intel: 1, reportAttribution: 'foresight' }).prepare).toBe(32)
    expect(scoreWith({ hanCavalry: { committed: true, strength: 1 }, reportAttribution: 'foresight' }).prepare).toBe(36)
    expect(scoreWith({ arriveEarly: false, reportAttribution: 'foresight' }).prepare).toBe(36)
    expect(scoreWith({ zhaoSortie: 'none', reportAttribution: 'foresight' }).prepare).toBe(28)
  })

  it('scores each cost component', () => {
    expect(scoreWith({ supply: 24, reportAttribution: 'foresight' }).cost).toBe(30)
    expect(scoreWith({ supply: 14, reportAttribution: 'foresight' }).cost).toBe(24)
    expect(scoreWith({ morale: 40, reportAttribution: 'foresight' }).cost).toBe(25)
    expect(scoreWith({ morale: 20, reportAttribution: 'foresight' }).cost).toBe(20)
    expect(
      scoreWith({ hanCavalry: { committed: true, strength: 2 }, reportAttribution: 'foresight' })
        .cost,
    ).toBe(26)
    expect(
      scoreWith({ hanCavalry: { committed: true, strength: 0 }, reportAttribution: 'foresight' })
        .cost,
    ).toBe(22)
  })

  it('scores attribution claims against the actual log', () => {
    expect(scoreWith({ reportAttribution: 'backwater' }).attribution).toBe(4)
    expect(scoreWith({ reportAttribution: 'cavalry' }).attribution).toBe(18)
    expect(
      scoreWith({ hanCavalry: { committed: true, strength: 1 }, reportAttribution: 'cavalry' })
        .attribution,
    ).toBe(12)
    expect(scoreWith({ reportAttribution: 'foresight' }).attribution).toBe(25)
    expect(
      scoreWith({
        zhaoCamp: { captured: true, flag: 'partial' },
        reportAttribution: 'foresight',
      }).attribution,
    ).toBe(10)
    expect(scoreWith({ reportAttribution: null }).attribution).toBe(0)
  })

  it('maps totals to the four grades', () => {
    expect(scoreWith({ reportAttribution: 'foresight' }).grade).toBe('甲')
    expect(
      scoreWith({
        zhaoCamp: { captured: true, flag: 'partial' },
        reportAttribution: 'foresight',
      }).grade,
    ).toBe('乙')
    expect(
      scoreWith({
        supply: 14,
        zhaoCamp: { captured: true, flag: 'partial' },
        reportAttribution: 'foresight',
      }).grade,
    ).toBe('丙')
    expect(scoreWith({ reportAttribution: 'backwater', supply: 10, morale: 20 }).grade).toBe('丁')
  })

  it('is a pure read that never changes the result', () => {
    const before = stateAt(12, mergePatch(HISTORICAL, { reportAttribution: 'foresight' }))
    const snapshot = JSON.stringify(before)
    scoreRun(before)
    scoreRun(before)
    expect(JSON.stringify(before)).toBe(snapshot)
    expect(before.battleOutcome).toBeNull()
  })
})
