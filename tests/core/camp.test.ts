import { describe, expect, it } from 'vitest'
import {
  applyCavalryDamage,
  campAttackForAction,
  campPrecheckPasses,
  resolveCamp,
} from '../../src/core/camp'
import { applyAction } from '../../src/core/reducer'
import { beginTurn } from '../../src/core/state'
import { stateAt } from './support'
import type { GameState } from '../../src/core/types'

function keys(state: GameState): string[] {
  return state.log.map((event) => event.reasonKey)
}

describe('camp precheck and early sortie', () => {
  it('refuses capture while Zhao holds camp', () => {
    const state = stateAt(9, {
      zhaoMain: { engaged: false, routed: false, escaped: false, zone: 'camp' },
      hanCavalry: { committed: true, strength: 3 },
    })
    expect(campPrecheckPasses(state)).toBe(false)

    const result = resolveCamp(state, 'flagtower').state
    expect(result.zhaoCamp.captured).toBe(false)
    expect(result.hanCavalry.strength).toBe(3)
    expect(keys(result)).toContain('CAMP_PRECHECK_FAILED')
  })

  it('throws back the R6 early sortie with retaken and light cavalry -2', () => {
    const state = stateAt(6, {
      supply: 40,
      zhaoMain: { engaged: false, zone: 'camp' },
      hanCavalry: { committed: false, strength: 3, zone: 'hills', status: 'intact' },
    })
    const result = resolveCamp(state, 'early').state
    expect(result.supply).toBe(40)
    expect(result.zhaoCamp.retaken).toBe(true)
    expect(result.zhaoCamp.captured).toBe(false)
    expect(result.hanCavalry.strength).toBe(1)
    expect(result.hanCavalry.committed).toBe(false)
    expect(result.hanCavalry.zone).toBe('hills')
  })
})

describe('guard tiers and the R-1 depth discount', () => {
  it('makes guard=1 free at depth 2', () => {
    const state = stateAt(9, {
      supply: 30,
      morale: 40,
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 1 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.hanCavalry.strength).toBe(3)
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.zhaoMain.cutOff).toBe(true)
    expect(result.supply).toBe(38)
    expect(result.morale).toBe(52)
    expect(result.zhaoMain.strength).toBe(3)
    expect(result.hanCavalry.zone).toBe('camp')
  })

  it('halves the guard=2 cost at depth 2', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 2 },
    })
    const result = resolveCamp(state, 'gate').state
    expect(result.hanCavalry.strength).toBe(2)
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.flagCap).toBe('partial')
  })

  it('charges full guard=2 cost when depth is not 2', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 0 },
      zhaoCamp: { guard: 2 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.hanCavalry.strength).toBe(1)
    expect(result.zhaoCamp.captured).toBe(true)
  })

  it('fails guard=3 with fewer than 3 light horse but still pays one', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 2, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 3 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.hanCavalry.strength).toBe(1)
    expect(result.zhaoCamp.captured).toBe(false)
    expect(keys(result)).toContain('CAMP_ATTACK_FAILED')
  })

  it('succeeds against guard=3 with a full light cavalry', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 0 },
      zhaoCamp: { guard: 3 },
    })
    const result = resolveCamp(state, 'gate').state
    expect(result.hanCavalry.strength).toBe(1)
    expect(result.zhaoCamp.captured).toBe(true)
  })

  it('sends the zone back to hills on a rescue', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '半背水', engaged: true, lineHeld: false, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 1 },
      zhaoCamp: { guard: 1 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.zhaoCamp.captured).toBe(false)
    expect(result.zhaoCamp.retaken).toBe(true)
    expect(result.hanCavalry.strength).toBe(0)
    expect(result.hanCavalry.status).toBe('destroyed')
    expect(result.hanCavalry.zone).toBe('hills')
    expect(keys(result)).toContain('ZHAO_RESCUE')
  })

  it('reports the depth-2 "too far" branch instead of a rescue', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '半背水', engaged: true, lineHeld: false, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 1 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.zhaoCamp.retaken).toBe(false)
    expect(keys(result)).toContain('ZHAO_TOO_FAR')
  })
})

describe('cavalry-zero and fire', () => {
  it('cancels the capture and destroys the corps at zero (R-7)', () => {
    const state = stateAt(9, {
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 1, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 0 },
      zhaoCamp: { guard: 2 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.hanCavalry.strength).toBe(0)
    expect(result.hanCavalry.status).toBe('destroyed')
    expect(result.zhaoCamp.captured).toBe(false)
    expect(keys(result)).toContain('CAVALRY_DESTROYED')
  })

  it('takes one backwater morale -25 when the corps is destroyed', () => {
    const state = stateAt(9, {
      morale: 50,
      hanMain: { formation: '背水', noRetreat: true, engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 2, zone: 'hills' },
    })
    const damaged = applyCavalryDamage(state, 2, 'TEST')
    expect(damaged.state.hanCavalry.strength).toBe(0)
    expect(damaged.state.hanCavalry.status).toBe('destroyed')
    expect(damaged.state.morale).toBe(25)
  })

  it('burns the camp for no grain and no light-horse loss', () => {
    const state = stateAt(9, {
      supply: 30,
      morale: 40,
      zhaoSortie: 'full',
      granaryBurned: true,
      zhaoTurnedEarly: true,
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 3 },
    })
    const result = resolveCamp(state, 'fire').state
    expect(result.zhaoCamp.guard).toBe(2)
    expect(result.hanCavalry.strength).toBe(3)
    expect(result.supply).toBe(30)
    expect(result.morale).toBe(42)
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.flagCap).toBe('partial')
  })

  it('prefers granaryBurned over splitRaid and applies turnedEarly -4', () => {
    const state = stateAt(9, {
      supply: 30,
      morale: 40,
      splitRaid: true,
      granaryBurned: true,
      zhaoTurnedEarly: true,
      zhaoSortie: 'full',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      hanCavalry: { committed: true, strength: 3, zone: 'hills' },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4, depth: 2 },
      zhaoCamp: { guard: 1 },
    })
    const result = resolveCamp(state, 'flagtower').state
    expect(result.supply).toBe(30)
    expect(result.morale).toBe(48)
  })
})

describe('R10 storm', () => {
  it('captures on guard<=2 and writes the N-2 fields', () => {
    const state = stateAt(10, {
      supply: 30,
      morale: 40,
      zhaoSortie: 'partial',
      hanMain: { formation: '背水', engaged: true, lineHeld: true, strength: 3 },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 6 },
      zhaoCamp: { captured: false, guard: 2 },
    })
    const result = resolveCamp(state, 'storm', { mainStrengthBefore: 3 }).state
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.zhaoCamp.flag).toBe('partial')
    expect(result.flagCap).toBe('partial')
    expect(result.zhaoMain.routed).toBe(true)
    expect(result.zhaoMain.strength).toBe(3)
    expect(result.supply).toBe(32)
    expect(result.morale).toBe(44)
  })

  it('fails on guard=3 without touching the camp', () => {
    const state = stateAt(10, {
      zhaoSortie: 'partial',
      hanMain: { formation: '背水', engaged: true, lineHeld: false, strength: 3 },
      zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 6 },
      zhaoCamp: { captured: false, guard: 3 },
    })
    const result = resolveCamp(state, 'storm', { mainStrengthBefore: 3 }).state
    expect(result.zhaoCamp.captured).toBe(false)
    expect(result.zhaoMain.routed).toBe(false)
    expect(keys(result)).toContain('SIEGE_OUTCOME')
  })

  it('requires a pre-action main strength of 2', () => {
    const state = stateAt(10, {
      hanMain: { strength: 2 },
      zhaoMain: { engaged: true, zone: 'bank', strength: 6 },
      zhaoCamp: { captured: false, guard: 1 },
    })
    const result = resolveCamp(state, 'storm', { mainStrengthBefore: 1 }).state
    expect(result.zhaoCamp.captured).toBe(false)
  })
})

describe('camp wiring', () => {
  it('maps camp actions and keeps A6-STORM out of the committed set', () => {
    expect(campAttackForAction('A6-STORM')).toBe('early')
    expect(campAttackForAction('A9-FIRE')).toBe('fire')
    expect(campAttackForAction('A10-STORM')).toBe('storm')
    expect(campAttackForAction('A11-GAP')).toBeNull()

    let state = stateAt(6, {
      supply: 40,
      zhaoConfidence: 70,
      hanMain: { formation: '背水', noRetreat: true, engaged: false, lineHeld: false, strength: 3 },
    })
    state = beginTurn(state).state
    state = applyAction(state, { id: 'A6-STORM', turnIndex: 6 }).state
    expect(state.zhaoCamp.retaken).toBe(true)
    expect(state.hanCavalry.committed).toBe(false)
    expect(state.hanCavalry.zone).toBe('hills')
    expect(state.zhaoCamp.guard).toBe(1)
  })
})
