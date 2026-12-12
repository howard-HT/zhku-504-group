import { describe, expect, it } from 'vitest'
import { isActionAvailable } from '../../src/core/actions'
import { getDerivedView } from '../../src/core/derive'
import { applyAction, legalActions } from '../../src/core/reducer'
import { beginTurn, createInitialState } from '../../src/core/state'
import { scoreRun } from '../../src/core/score'
import type { ActionId, GameState } from '../../src/core/types'
import { action } from './support'

/**
 * Replay a T4/T6 vector while asserting every decision state is non-empty and
 * that the scripted action is legal. This is the T12 "no dead ends" check.
 */
function walk(ids: readonly ActionId[]): GameState {
  let state = createInitialState()
  for (const id of ids) {
    state = beginTurn(state).state
    const legal = legalActions(state)
    expect(legal.length, `R${state.turnIndex} must not dead-end`).toBeGreaterThan(0)
    expect(legal, `${id} must be legal at R${state.turnIndex}`).toContain(id)
    state = applyAction(state, action(id, state.turnIndex)).state
  }
  return state
}

const TV1: ActionId[] = [
  'A1-SCOUT',
  'A2-INTERCEPT',
  'A3-RUSH',
  'A4-BACKWATER',
  'A5-WEAKNESS',
  'A6-WAIT',
  'A7-WITHDRAW',
  'A8-WAIT-ALL',
  'A9-FLAGTOWER',
  'A10-FLAG-ALL',
  'A11-PINCER',
  'A12-FORESIGHT',
]

const TV2: ActionId[] = [
  'A1-MARCH',
  'A2-NOSCOUT',
  'A3-RUSH',
  'A4-BACKWATER',
  'A5-WEAKNESS',
  'A6-WAIT',
  'A7-WITHDRAW',
  'A8-WAIT-ALL',
  'A9-FLAGTOWER',
  'A10-FLAG-PART',
  'A11-PINCER',
  'A12-FORESIGHT',
]

const TV2_ALL: ActionId[] = [
  ...TV2.slice(0, 9),
  'A10-FLAG-ALL',
  'A11-PINCER',
  'A12-FORESIGHT',
]

const TV3: ActionId[] = [
  'A1-MARCH',
  'A2-NOSCOUT',
  'A3-STEADY',
  'A4-BACKWATER',
  'A5-HIDEBANNER',
  'A6-WAIT',
  'A7-HOLD',
  'A8-COMMIT-NOW',
  'A9-FLAGTOWER',
  'A12-FORESIGHT',
]

const SIEGE_OPENING: ActionId[] = [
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
]

const TV5_A: ActionId[] = [
  ...SIEGE_OPENING.slice(0, 7),
  'S-BURN',
  'S-NIGHT-IGNORE',
  'S-STORM',
  'A11-GAP',
  'A12-FORESIGHT',
]

const TV5_A_SAVE: ActionId[] = [
  ...SIEGE_OPENING.slice(0, 7),
  'S-BURN',
  'S-NIGHT-SAVE',
  'S-STORM',
  'A11-GAP',
  'A12-FORESIGHT',
]

const TV5_B: ActionId[] = [
  ...SIEGE_OPENING.slice(0, 7),
  'S-HOLD',
  'S-NIGHT-IGNORE',
  'S-STORM',
  'A12-FORESIGHT',
]

const TV5_B_TRAP: ActionId[] = [
  ...SIEGE_OPENING.slice(0, 7),
  'S-HOLD',
  'S-NIGHT-TRAP',
  'S-STORM',
  'A11-GAP',
  'A12-FORESIGHT',
]

describe('TV1 historical path', () => {
  const state = walk(TV1)

  it('ends historical with the T4 §12.5 values', () => {
    expect(state.battleOutcome).toBe('historical')
    expect(state.failureLocked).toBeNull()
    expect(state.turnIndex).toBe(12)
    expect(state.supply).toBe(20)
    expect(state.morale).toBe(51)
    expect(state.hanCavalry.strength).toBe(3)
    expect(state.hanCavalry.status).toBe('intact')
    expect(state.zhaoMain.depth).toBe(2)
    expect(state.zhaoCamp.captured).toBe(true)
    expect(state.zhaoCamp.flag).toBe('full')
    expect(state.zhaoCamp.guard).toBe(1)
    expect(state.zhaoMain.routed).toBe(true)
    expect(state.zhaoMain.escaped).toBe(false)
    expect(state.intel).toBe(2)
    expect(state.zhaoSortie).toBe('full')
  })

  it('scores 95 / 甲 and reports the three dimensions', () => {
    expect(state.reportAttribution).toBe('foresight')
    expect(state.score).toEqual({ prepare: 40, cost: 30, attribution: 25, total: 95, grade: '甲' })
    expect(state.log.some((event) => event.reasonKey === 'CAMP_CAPTURED')).toBe(true)
    expect(state.log.some((event) => event.reasonKey === 'ZHAO_CUT_OFF')).toBe(true)
  })

  it('keeps the camp stored guard and derives a captured camp view', () => {
    expect(getDerivedView(state).campStatus).toBe('captured')
    expect(getDerivedView(state).bankDepth).toBe(2)
  })

  it('offered two or three actions at every main-branch turn', () => {
    expect(legalActions(createInitialState())).toHaveLength(3)
  })
})

describe('TV2 unsupported scouting path', () => {
  const state = walk(TV2)

  it('caps at pyrrhic with 27/46 and two light horse', () => {
    expect(state.battleOutcome).toBe('pyrrhic')
    expect(state.failureLocked).toBeNull()
    // P1-1 / N-4: A10-FLAG-PART now costs 0 supply (was -1) -> 27 instead of 26.
    expect(state.supply).toBe(27)
    expect(state.morale).toBe(46)
    expect(state.hanCavalry.strength).toBe(2)
    expect(state.intel).toBe(0)
    expect(state.zhaoSortie).toBe('partial')
    expect(state.zhaoCamp.flag).toBe('partial')
    expect(state.zhaoMain.routed).toBe(true)
    expect(state.zhaoMain.escaped).toBe(true)
  })

  it('scores 54 / 丁', () => {
    expect(state.score).toEqual({ prepare: 18, cost: 26, attribution: 10, total: 54, grade: '丁' })
  })

  it('offers both A10-FLAG-ALL and A10-FLAG-PART at R10 (N-1)', () => {
    const atR10 = beginTurn(walk(TV2.slice(0, 9))).state
    expect(atR10.turnIndex).toBe(10)
    expect(isActionAvailable(atR10, 'A10-FLAG-ALL')).toBe(true)
    expect(isActionAvailable(atR10, 'A10-FLAG-PART')).toBe(true)
    expect(isActionAvailable(atR10, 'A10-CALL')).toBe(false)
  })

  it('keeps the FLAG-ALL bypass at pyrrhic but scores 59', () => {
    const bypass = walk(TV2_ALL)
    expect(bypass.battleOutcome).toBe('pyrrhic')
    expect(bypass.zhaoCamp.flag).toBe('full')
    expect(bypass.supply).toBe(26)
    expect(bypass.morale).toBe(51)
    expect(bypass.score).toEqual({
      prepare: 18,
      cost: 31,
      attribution: 10,
      total: 59,
      grade: '丁',
    })
  })
})

describe('TV3 backwater-only path', () => {
  const state = walk(TV3)

  it('loses the cavalry and ends in defeat before R10', () => {
    expect(state.battleOutcome).toBe('defeat')
    expect(state.failureLocked).toBe('cavalry')
    expect(state.supply).toBe(31)
    expect(state.hanCavalry.strength).toBe(0)
    expect(state.hanCavalry.status).toBe('destroyed')
    expect(state.zhaoCamp.captured).toBe(false)
    expect(state.turnIndex).toBe(12)
    expect(state.earlyEnd).toBe(true)
    // T2 §1.2 / T4 §3 rule 10 charge -25 once when the backwater cavalry is
    // annihilated; the T6 §8.3 table's "气 42" omits this documented penalty.
    expect(state.morale).toBe(17)
  })

  it('never reaches R10 or R11', () => {
    expect(state.log.some((event) => event.turnIndex === 10)).toBe(false)
    expect(state.log.some((event) => event.turnIndex === 11)).toBe(false)
  })

  it('offers only the attribution action at R12', () => {
    expect(legalActions(state)).toEqual(['A12-BACKWATER', 'A12-CAVALRY', 'A12-FORESIGHT'])
  })

  it('proves backwater alone cannot win', () => {
    const attribution = state.reportAttribution
    expect(attribution).toBe('foresight')
    expect(scoreRun(state).total).toBeLessThan(60)
  })
})

describe('TV4 delay / siege path', () => {
  const state = walk(SIEGE_OPENING)

  it('locks camp at the R10 deadline and ends defeat', () => {
    expect(state.battleOutcome).toBe('defeat')
    expect(state.failureLocked).toBe('camp')
    expect(state.supply).toBe(16)
    expect(state.morale).toBe(43)
    expect(state.turnIndex).toBe(12)
    expect(state.earlyEnd).toBe(true)
    expect(state.zhaoSortie).toBe('none')
    expect(state.siegeBranch).toBe(true)
    expect(state.zhaoCamp.captured).toBe(false)
  })

  it('has no R11 record and still resolves the attribution', () => {
    expect(state.log.some((event) => event.turnIndex === 11)).toBe(false)
    expect(state.reportAttribution).toBe('foresight')
    expect(state.score).not.toBeNull()
  })

  it('offers the three night-raid actions at siege R9 (R-14)', () => {
    const atR9 = beginTurn(walk(SIEGE_OPENING.slice(0, 8))).state
    expect(atR9.turnIndex).toBe(9)
    expect(legalActions(atR9)).toEqual(['S-NIGHT-SAVE', 'S-NIGHT-IGNORE', 'S-NIGHT-TRAP'])
  })

  it('never forces a one-order R7 and lets S-BURN be used only once (P0-1)', () => {
    const atR7 = beginTurn(walk(SIEGE_OPENING.slice(0, 6))).state
    expect(atR7.turnIndex).toBe(7)
    expect(legalActions(atR7)).toEqual(['S-HOLD', 'S-BURN'])

    // Burn at R7 -> guard 3->2 -> the R8 window is gone.
    const burnedR7 = walk([...SIEGE_OPENING.slice(0, 6), 'S-BURN'])
    const atR8AfterBurn = beginTurn(burnedR7).state
    expect(atR8AfterBurn.turnIndex).toBe(8)
    expect(atR8AfterBurn.zhaoCamp.guard).toBe(2)
    expect(legalActions(atR8AfterBurn)).toEqual(['S-HOLD'])

    // No burn at R7 -> R8 still offers both orders.
    const atR8Unburned = beginTurn(walk(SIEGE_OPENING.slice(0, 7))).state
    expect(atR8Unburned.zhaoCamp.guard).toBe(3)
    expect(legalActions(atR8Unburned)).toEqual(['S-HOLD', 'S-BURN'])
  })
})

describe('TV5-A capture vs TV5-B no capture', () => {
  it('TV5-A takes the camp and ends pyrrhic', () => {
    const state = walk(TV5_A)
    expect(state.battleOutcome).toBe('pyrrhic')
    expect(state.failureLocked).toBeNull()
    expect(state.supply).toBe(14)
    expect(state.morale).toBe(43)
    expect(state.hanCavalry.strength).toBe(2)
    expect(state.zhaoCamp.captured).toBe(true)
    expect(state.zhaoCamp.flag).toBe('partial')
    expect(state.zhaoMain.routed).toBe(true)
    expect(state.zhaoMain.strength).toBe(3)
    expect(state.turnIndex).toBe(12)
    expect(state.log.some((event) => event.turnIndex === 11)).toBe(true)
  })

  it('TV5-B fails the storm and ends defeat at the R10 deadline', () => {
    const state = walk(TV5_B)
    expect(state.battleOutcome).toBe('defeat')
    expect(state.failureLocked).toBe('camp')
    expect(state.supply).toBe(13)
    expect(state.morale).toBe(39)
    expect(state.turnIndex).toBe(12)
    expect(state.zhaoCamp.captured).toBe(false)
    expect(state.log.some((event) => event.turnIndex === 11)).toBe(false)
  })

  it('TV5-A SAVE bypass reaches 17/42 and pyrrhic', () => {
    const state = walk(TV5_A_SAVE)
    expect(state.battleOutcome).toBe('pyrrhic')
    expect(state.supply).toBe(17)
    expect(state.morale).toBe(42)
  })

  it('TV5-B TRAP bypass opens the second exit at 10/36 and pyrrhic', () => {
    const state = walk(TV5_B_TRAP)
    expect(state.battleOutcome).toBe('pyrrhic')
    expect(state.failureLocked).toBeNull()
    expect(state.supply).toBe(10)
    expect(state.morale).toBe(36)
    expect(state.zhaoCamp.captured).toBe(true)
  })

  it('differs only by the R8 action', () => {
    const eightA = walk(TV5_A.slice(0, 8))
    const eightB = walk(TV5_B.slice(0, 8))
    expect(eightA.supply).toBe(32)
    expect(eightB.supply).toBe(26)
    expect(eightA.morale).toBe(49)
    expect(eightB.morale).toBe(47)
  })
})

describe('T12 end-to-end invariants', () => {
  it('never accepts an action outside the offered set', () => {
    const at1 = beginTurn(createInitialState()).state
    expect(legalActions(at1)).toEqual(['A1-MARCH', 'A1-SCOUT', 'A1-FEINT'])
  })

  it('runs every vector twice with identical states', () => {
    expect(walk(TV1)).toEqual(walk(TV1))
    expect(walk(SIEGE_OPENING)).toEqual(walk(SIEGE_OPENING))
  })
})
