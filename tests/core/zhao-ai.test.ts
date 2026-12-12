import { describe, expect, it } from 'vitest'
import {
  computeGateScore,
  gateGuardOf,
  gateSortieOf,
  probeOf,
  resolveGate,
  resolveZhaoAI,
  tierOf,
} from '../../src/core/zhao-ai'
import { resolveActionEffects } from '../../src/core/actions'
import type { GameState } from '../../src/core/types'
import { action, stateAt } from './support'

const BACKWATER = {
  formation: '背水' as const,
  noRetreat: true,
  zone: 'bank' as const,
  engaged: false,
  lineHeld: false,
  strength: 3,
}

function reasonKeys(state: GameState): string[] {
  return state.log.map((event) => event.reasonKey)
}

describe('probeOf', () => {
  it('uses the T4 tier boundaries', () => {
    expect(tierOf(49)).toBe(0)
    expect(tierOf(50)).toBe(1)
    expect(tierOf(64)).toBe(1)
    expect(tierOf(65)).toBe(2)
  })

  it('zeroes the four probe-override actions', () => {
    const hot = stateAt(5, { zhaoConfidence: 90, zhaoAlert: 0 })
    expect(probeOf(hot, 'A1-FEINT')).toBe(0)
    expect(probeOf(hot, 'A3-RUSH')).toBe(0)
    expect(probeOf(hot, 'A3-STEADY')).toBe(0)
    expect(probeOf(hot, 'A4-TERRAIN')).toBe(0)
    expect(probeOf(hot, 'A5-WEAKNESS')).toBe(2)
  })

  it('subtracts alert and clamps to 0..2', () => {
    expect(probeOf(stateAt(5, { zhaoConfidence: 51, zhaoAlert: 0 }), 'A5-WEAKNESS')).toBe(1)
    expect(probeOf(stateAt(5, { zhaoConfidence: 51, zhaoAlert: 1 }), 'A5-WEAKNESS')).toBe(0)
    expect(probeOf(stateAt(5, { zhaoConfidence: 40, zhaoAlert: 2 }), 'A5-WEAKNESS')).toBe(0)
    expect(probeOf(stateAt(5, { zhaoConfidence: 90, zhaoAlert: 0 }), 'A5-WEAKNESS')).toBe(2)
  })
})

describe('R6 gate', () => {
  it('maps 54/55 and 69/70 to the three tiers', () => {
    expect(gateSortieOf(54)).toBe('none')
    expect(gateSortieOf(55)).toBe('partial')
    expect(gateSortieOf(69)).toBe('partial')
    expect(gateSortieOf(70)).toBe('full')
    expect(gateGuardOf('full')).toBe(1)
    expect(gateGuardOf('partial')).toBe(2)
    expect(gateGuardOf('none')).toBe(3)
  })

  it('applies the modifier formula', () => {
    const plain = stateAt(6, { zhaoConfidence: 60 })
    expect(computeGateScore(plain)).toBe(60)

    expect(
      computeGateScore(stateAt(6, { zhaoConfidence: 60, hanShowedWeakness: true })),
    ).toBe(66)
    expect(
      computeGateScore(
        stateAt(6, { zhaoConfidence: 60, hanShowedWeakness: true, hanHiddenBanner: true }),
      ),
    ).toBe(70)
    expect(computeGateScore(stateAt(6, { zhaoConfidence: 60, zhaoAlert: 2 }))).toBe(52)
    expect(
      computeGateScore(
        stateAt(6, {
          zhaoConfidence: 60,
          hanMain: { formation: '据险' },
        }),
      ),
    ).toBe(54)
    expect(computeGateScore(stateAt(6, { zhaoConfidence: 60, supply: 10 }))).toBe(65)
  })

  it('settles full, partial and none with guard, commitment and branch', () => {
    const full = resolveGate(stateAt(6, { zhaoConfidence: 70 }))
    expect(full.gateScore).toBe(70)
    expect(full.state.zhaoSortie).toBe('full')
    expect(full.state.zhaoCamp.guard).toBe(1)
    expect(full.state.zhaoMain).toMatchObject({ committed: true, zone: 'bank' })
    expect(full.state.siegeBranch).toBe(false)

    const partial = resolveGate(stateAt(6, { zhaoConfidence: 60 }))
    expect(partial.state.zhaoSortie).toBe('partial')
    expect(partial.state.zhaoCamp.guard).toBe(2)
    expect(partial.state.zhaoMain.committed).toBe(true)

    const none = resolveGate(stateAt(6, { zhaoConfidence: 54 }))
    expect(none.state.zhaoSortie).toBe('none')
    expect(none.state.zhaoCamp.guard).toBe(3)
    expect(none.state.zhaoMain).toMatchObject({ committed: false, zone: 'camp' })
    expect(none.state.siegeBranch).toBe(true)
  })

  it('does not run before R6', () => {
    const early = stateAt(5, { zhaoConfidence: 90 })
    const result = resolveGate(early)
    expect(result.state).toBe(early)
    expect(result.state.zhaoSortie).toBeNull()
  })
})

describe('R1-R5 reactions', () => {
  it('charges the extra contact morale only when the turn-start probe is 2', () => {
    const hotStart = stateAt(5, { zhaoConfidence: 70, zhaoAlert: 0, morale: 55 })
    const hotAfter = resolveActionEffects(hotStart, action('A5-WEAKNESS', 5)).state
    const hot = resolveZhaoAI(hotAfter, hotStart, { id: 'A5-WEAKNESS' })
    expect(hot.state.morale).toBe(46)
    expect(reasonKeys(hot.state)).toContain('ZHAO_PROBE_CONTACT')
    expect(reasonKeys(hot.state)).toContain('ZHAO_PROBE_TIER')

    const coldStart = stateAt(5, { zhaoConfidence: 51, zhaoAlert: 0, morale: 55 })
    const coldAfter = resolveActionEffects(coldStart, action('A5-WEAKNESS', 5)).state
    const cold = resolveZhaoAI(coldAfter, coldStart, { id: 'A5-WEAKNESS' })
    expect(cold.state.morale).toBe(50)
    expect(reasonKeys(cold.state)).not.toContain('ZHAO_PROBE_CONTACT')
  })
})

describe('R6-R11 reactions', () => {
  it('writes depth only for A6-FEIGN on a real sortie', () => {
    const start = stateAt(6, {
      zhaoConfidence: 70,
      supply: 50,
      hanMain: BACKWATER,
      morale: 50,
    })
    const after = resolveActionEffects(start, action('A6-FEIGN', 6)).state
    const ai = resolveZhaoAI(after, start, { id: 'A6-FEIGN' })
    expect(ai.state.zhaoSortie).toBe('full')
    expect(ai.state.zhaoMain.depth).toBe(1)

    const siegeStart = stateAt(6, {
      zhaoConfidence: 20,
      supply: 50,
      hanMain: BACKWATER,
      morale: 50,
    })
    const siegeAfter = resolveActionEffects(siegeStart, action('A6-FEIGN', 6)).state
    const siege = resolveZhaoAI(siegeAfter, siegeStart, { id: 'A6-FEIGN' })
    expect(siege.state.zhaoSortie).toBe('none')
    expect(siege.state.zhaoMain.depth).toBe(0)
    expect(reasonKeys(siege.state)).toContain('ZHAO_NO_CHASE')
  })

  it('engages, sets lineHeld and applies attrition on R7 withdrawal', () => {
    const start = stateAt(7, {
      zhaoSortie: 'full',
      morale: 51,
      hanMain: BACKWATER,
      zhaoMain: { engaged: false, zone: 'camp', committed: true, strength: 6, depth: 0 },
    })
    const after = resolveActionEffects(start, action('A7-WITHDRAW', 7)).state
    expect(after.morale).toBe(46)

    const ai = resolveZhaoAI(after, start, { id: 'A7-WITHDRAW' })
    expect(ai.state.morale).toBe(40)
    expect(ai.state.zhaoMain).toMatchObject({ engaged: true, depth: 1, strength: 5, zone: 'bank' })
    expect(ai.state.hanMain.lineHeld).toBe(true)
  })

  it('charges only one main-army loss on a 据险 withdrawal', () => {
    const start = stateAt(7, {
      zhaoSortie: 'full',
      morale: 51,
      intel: 0,
      hanMain: {
        formation: '据险' as const,
        noRetreat: false,
        zone: 'bank' as const,
        engaged: true,
        lineHeld: false,
        strength: 3,
      },
      zhaoMain: { engaged: false, zone: 'camp', committed: true, strength: 6, depth: 0 },
    })
    const after = resolveActionEffects(start, action('A7-WITHDRAW', 7)).state
    expect(after.hanMain.strength).toBe(2)
    const ai = resolveZhaoAI(after, start, { id: 'A7-WITHDRAW' })
    expect(ai.state.hanMain.strength).toBe(2)
  })

  it('never double-charges the total attack for A7-CHARGE and forces lineHeld=false', () => {
    const start = stateAt(7, {
      zhaoSortie: 'full',
      morale: 55,
      hanMain: BACKWATER,
      zhaoMain: { engaged: false, zone: 'camp', committed: true, strength: 6, depth: 0 },
    })
    const after = resolveActionEffects(start, action('A7-CHARGE', 7)).state
    expect(after.morale).toBe(45)
    expect(after.zhaoMain.strength).toBe(5)

    const ai = resolveZhaoAI(after, start, { id: 'A7-CHARGE' })
    expect(ai.state.morale).toBe(45)
    expect(ai.state.hanMain.lineHeld).toBe(false)
    expect(ai.state.hanMain.strength).toBe(2)
    expect(ai.state.zhaoMain.strength).toBe(5)
  })

  it('lets 据险 hold only when intel confirms the position', () => {
    const base = {
      zhaoSortie: 'full' as const,
      morale: 51,
      hanMain: {
        formation: '据险' as const,
        noRetreat: false,
        zone: 'bank' as const,
        engaged: true,
        lineHeld: false,
        strength: 3,
      },
      zhaoMain: {
        engaged: true,
        zone: 'bank' as const,
        committed: true,
        strength: 6,
        depth: 0 as const,
      },
    }
    const withIntel = resolveZhaoAI(stateAt(7, { ...base, intel: 1 }), stateAt(7, base), {
      id: 'A7-HOLD',
    }).state
    expect(withIntel.hanMain.lineHeld).toBe(true)
    expect(withIntel.zhaoMain.strength).toBe(5)
    expect(withIntel.hanMain.strength).toBe(3)

    const withoutIntel = resolveZhaoAI(stateAt(7, { ...base, intel: 0 }), stateAt(7, base), {
      id: 'A7-HOLD',
    }).state
    expect(withoutIntel.hanMain.lineHeld).toBe(false)
    expect(withoutIntel.zhaoMain.strength).toBe(6)
    expect(withoutIntel.hanMain.strength).toBe(2)
  })

  it('writes depth for A8-WAIT-ALL and clamps at 2', () => {
    const start = stateAt(8, {
      zhaoSortie: 'full',
      hanMain: { ...BACKWATER, engaged: true, lineHeld: true },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 1 },
    })
    const after = resolveActionEffects(start, action('A8-WAIT-ALL', 8)).state
    const ai = resolveZhaoAI(after, start, { id: 'A8-WAIT-ALL' })
    expect(ai.state.zhaoMain.depth).toBe(2)
    expect(ai.state.zhaoMain.strength).toBe(3)
  })

  it('adds the third Zhao attrition on R9 when the line holds', () => {
    const start = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { ...BACKWATER, engaged: true, lineHeld: true },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
    })
    const ai = resolveZhaoAI(start, start, { id: 'A9-FLAGTOWER' })
    expect(ai.state.zhaoMain.strength).toBe(3)
    expect(reasonKeys(ai.state)).toContain('ZHAO_ATTRITION')
  })

  it('is deterministic for the same state and action', () => {
    const start = stateAt(7, { zhaoSortie: 'full', morale: 51, hanMain: BACKWATER })
    const after = resolveActionEffects(start, action('A7-WITHDRAW', 7)).state
    const first = resolveZhaoAI(after, start, { id: 'A7-WITHDRAW' })
    const second = resolveZhaoAI(after, start, { id: 'A7-WITHDRAW' })
    expect(first.state).toEqual(second.state)
    expect(first.events).toEqual(second.events)
  })
})
