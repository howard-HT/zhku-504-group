import { describe, expect, it } from 'vitest'
import {
  availableActionIds,
  isActionAvailable,
  resolveActionEffects,
  resolvedActionAtTurn,
} from '../../src/core/actions'
import { appendEvent } from '../../src/core/events'
import { ACTION_IDS, type ActionId, type GameState } from '../../src/core/types'
import { ACTIONS, actionDefinition } from '../../src/data/actions'
import { action, campReady, siegeReady, stateAt } from './support'

const BACKWATER = {
  formation: '背水' as const,
  noRetreat: true,
  zone: 'bank' as const,
  engaged: false,
  lineHeld: false,
  strength: 3,
}

const FULL_MAIN = {
  formation: '背水' as const,
  noRetreat: false,
  zone: 'bank' as const,
  engaged: true,
  lineHeld: true,
  strength: 3,
}

function fixtures(): ReadonlyArray<{ readonly id: ActionId; readonly state: GameState }> {
  const early: ActionId[] = [
    'A1-MARCH',
    'A1-SCOUT',
    'A1-FEINT',
    'A2-INTERCEPT',
    'A2-BRIBE',
    'A2-NOSCOUT',
    'A3-RUSH',
    'A3-STEADY',
    'A3-SPLIT',
    'A4-BACKWATER',
    'A4-TERRAIN',
    'A4-HALF',
  ]
  const rows: Array<{ id: ActionId; state: GameState }> = early.map((id) => ({
    id,
    state: stateAt(Number(id.slice(1, 2)), { hanMain: BACKWATER }),
  }))

  const r5 = stateAt(5, { hanMain: BACKWATER })
  const r6 = stateAt(6, { hanMain: BACKWATER })
  const r7 = stateAt(7, {
    zhaoSortie: 'full',
    hanMain: FULL_MAIN,
    zhaoMain: { engaged: true, zone: 'bank', committed: true },
    hanCavalry: { committed: false, strength: 3, zone: 'hills', status: 'intact' },
  })
  const r8 = stateAt(8, {
    zhaoSortie: 'full',
    hanMain: FULL_MAIN,
    zhaoMain: { engaged: true, zone: 'bank', committed: true },
    hanCavalry: { committed: false, strength: 3, zone: 'hills', status: 'intact' },
  })
  const r10Captured = stateAt(10, {
    zhaoSortie: 'full',
    intel: 2,
    hanMain: FULL_MAIN,
    hanCavalry: { committed: true, strength: 3, zone: 'camp', status: 'intact' },
    zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 2 },
    zhaoCamp: { captured: true, guard: 1 },
  })
  const r10Open = stateAt(10, {
    zhaoSortie: 'partial',
    hanMain: FULL_MAIN,
    hanCavalry: { committed: true, strength: 2, zone: 'camp', status: 'intact' },
    zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 4 },
    zhaoCamp: { captured: false, guard: 2 },
  })
  const r11 = stateAt(11, {
    zhaoSortie: 'full',
    morale: 55,
    intel: 2,
    hanMain: FULL_MAIN,
    hanCavalry: { committed: true, strength: 2, zone: 'camp', status: 'intact' },
    zhaoMain: { engaged: true, zone: 'bank', committed: true, strength: 2 },
    zhaoCamp: { captured: true, flag: 'full', guard: 1 },
  })
  const r12 = stateAt(12, { phase: 'attribution', battleOutcome: 'defeat' })

  rows.push(
    { id: 'A5-WEAKNESS', state: r5 },
    { id: 'A5-PROVOKE', state: r5 },
    { id: 'A5-HIDEBANNER', state: r5 },
    { id: 'A6-STORM', state: r6 },
    { id: 'A6-WAIT', state: r6 },
    { id: 'A6-FEIGN', state: r6 },
    { id: 'A7-WITHDRAW', state: r7 },
    { id: 'A7-HOLD', state: r7 },
    { id: 'A7-CHARGE', state: r7 },
    { id: 'A8-COMMIT-NOW', state: r8 },
    { id: 'A8-WAIT-ALL', state: r8 },
    { id: 'A8-BURN', state: r8 },
    { id: 'A9-FLAGTOWER', state: campReady() },
    { id: 'A9-GATE', state: campReady() },
    { id: 'A9-FIRE', state: campReady() },
    { id: 'A10-FLAG-ALL', state: r10Captured },
    { id: 'A10-FLAG-PART', state: r10Captured },
    { id: 'A10-CALL', state: r10Captured },
    { id: 'A10-STORM', state: r10Open },
    { id: 'A11-PINCER', state: r11 },
    { id: 'A11-GAP', state: r11 },
    { id: 'A11-PURSUE', state: r11 },
    { id: 'A12-BACKWATER', state: r12 },
    { id: 'A12-CAVALRY', state: r12 },
    { id: 'A12-FORESIGHT', state: r12 },
    { id: 'S-HOLD', state: siegeReady(7) },
    { id: 'S-BURN', state: siegeReady(8, { hanCavalry: { strength: 2 } }) },
    { id: 'S-STORM', state: siegeReady(10) },
    { id: 'S-NIGHT-SAVE', state: siegeReady(9) },
    { id: 'S-NIGHT-IGNORE', state: siegeReady(9) },
    { id: 'S-NIGHT-TRAP', state: siegeReady(9) },
  )
  return rows
}

describe('action table', () => {
  it('defines the 36 main actions, A10-STORM and the six S-* actions once each', () => {
    const ids = ACTIONS.map((definition) => definition.id)
    expect(new Set(ids).size).toBe(43)
    expect([...ids].sort()).toEqual([...ACTION_IDS].sort())
    expect(ACTIONS.filter((definition) => definition.branch === 'main')).toHaveLength(36)
    expect(ACTIONS.filter((definition) => definition.branch === 'collapse')).toHaveLength(1)
    expect(ACTIONS.filter((definition) => definition.branch === 'siege')).toHaveLength(6)
    expect(ACTIONS.every((definition) => definition.reasonKey.startsWith('ACT_'))).toBe(true)
    expect(ACTIONS.every((definition) => definition.label === '')).toBe(true)
  })

  it('keeps every action available in its natural fixture and never dead-ends', () => {
    for (const { id, state } of fixtures()) {
      expect(isActionAvailable(state, id), `${id} should be available`).toBe(true)
      expect(availableActionIds(state).length, `${id} state must not dead-end`).toBeGreaterThan(0)
    }
  })

  it('offers the expected action count per representative state', () => {
    expect(availableActionIds(stateAt(1, { hanMain: BACKWATER }))).toHaveLength(3)
    expect(availableActionIds(siegeReady(9))).toHaveLength(3)
    expect(availableActionIds(siegeReady(7))).toEqual(['S-HOLD', 'S-BURN'])
    expect(availableActionIds(siegeReady(8))).toEqual(['S-HOLD', 'S-BURN'])
    expect(availableActionIds(campReady())).toHaveLength(3)
    expect(
      availableActionIds(
        stateAt(10, {
          zhaoSortie: 'full',
          intel: 2,
          zhaoCamp: { captured: true, guard: 1 },
        }),
      ),
    ).toHaveLength(3)
    expect(
      availableActionIds(
        stateAt(10, { zhaoSortie: 'partial', zhaoCamp: { captured: false, guard: 2 } }),
      ),
    ).toEqual(['A10-STORM'])
  })

  it('rejects actions outside their turn or state preconditions', () => {
    const turn1 = stateAt(1, { hanMain: BACKWATER })
    expect(isActionAvailable(turn1, 'A2-INTERCEPT')).toBe(false)
    expect(isActionAvailable(stateAt(5, { hanMain: BACKWATER, zhaoAlert: 2 }), 'A5-PROVOKE')).toBe(
      false,
    )
    expect(isActionAvailable(stateAt(5, { hanMain: BACKWATER }), 'A5-WEAKNESS')).toBe(true)

    const afterFeign = appendEvent(
      stateAt(7, { zhaoSortie: 'full', hanMain: FULL_MAIN }),
      {
        turnIndex: 6,
        phase: 'brief',
        field: 'supply',
        oldValue: 1,
        newValue: 0,
        reasonKey: 'ACT_FEIGN_DEEP',
      },
    )
    expect(isActionAvailable(afterFeign, 'A7-CHARGE')).toBe(false)
    expect(resolvedActionAtTurn(afterFeign, 'A6-FEIGN', 6)).toBe(true)

    const noCommit = campReady({ hanCavalry: { committed: false, strength: 3 } })
    expect(isActionAvailable(noCommit, 'A9-GATE')).toBe(false)

    const capped = stateAt(10, {
      zhaoSortie: 'full',
      zhaoCamp: { captured: true, guard: 1 },
      flagCap: 'partial',
    })
    expect(isActionAvailable(capped, 'A10-FLAG-ALL')).toBe(false)
    expect(isActionAvailable(capped, 'A10-FLAG-PART')).toBe(true)

    expect(isActionAvailable(siegeReady(9), 'A9-FIRE')).toBe(false)
    expect(isActionAvailable(campReady(), 'S-HOLD')).toBe(false)
    expect(isActionAvailable(campReady(), 'A9-FIRE')).toBe(true)
  })

  it('keeps reason keys addressable per id', () => {
    expect(actionDefinition('A9-FLAGTOWER').reasonKey).toBe('ACT_TAKE_FLAGTOWER')
    expect(actionDefinition('S-NIGHT-TRAP').reasonKey).toBe('ACT_SIEGE_NIGHT_TRAP')
  })

  it('offers the R7 second siege order but lets S-BURN be used only once (P0-1)', () => {
    // R7 must never be a one-order turn: S-HOLD + S-BURN are both offered.
    expect(availableActionIds(siegeReady(7))).toEqual(['S-HOLD', 'S-BURN'])
    expect(isActionAvailable(siegeReady(7), 'S-BURN')).toBe(true)

    // The burn itself drops guard 3 -> 2, which closes the window at R8.
    const burned = resolveActionEffects(
      siegeReady(7, { supply: 40, zhaoCamp: { guard: 3 }, hanCavalry: { strength: 3 } }),
      action('S-BURN', 7),
    ).state
    expect(burned.zhaoCamp.guard).toBe(2)
    expect(burned.hanCavalry.strength).toBe(2)
    expect(isActionAvailable(siegeReady(8, { zhaoCamp: { guard: 2 } }), 'S-BURN')).toBe(false)

    // Skipping the burn at R7 keeps it available at R8.
    expect(availableActionIds(siegeReady(8, { zhaoCamp: { guard: 3 } }))).toEqual([
      'S-HOLD',
      'S-BURN',
    ])
    expect(isActionAvailable(siegeReady(8, { zhaoCamp: { guard: 2 } }), 'S-BURN')).toBe(false)
    expect(isActionAvailable(siegeReady(7, { hanCavalry: { strength: 1 } }), 'S-BURN')).toBe(false)
  })
})

describe('action effects', () => {
  it('applies the R1 supply and intel rows', () => {
    const base = stateAt(1, { supply: 60 })
    expect(resolveActionEffects(base, action('A1-MARCH', 1)).state).toMatchObject({
      supply: 57,
      columnMoving: true,
    })
    const scout = resolveActionEffects(base, action('A1-SCOUT', 1)).state
    expect(scout.supply).toBe(56)
    expect(scout.intel).toBe(1)
    expect(scout.intelSources).toEqual(['scout'])

    const feint = resolveActionEffects(base, action('A1-FEINT', 1)).state
    expect(feint).toMatchObject({ supply: 55, morale: 53, zhaoConfidence: 45, zhaoAlert: 1 })
  })

  it('applies the R2 tags: intercept needs a prior source for reject, bribe always has camp', () => {
    const noSource = resolveActionEffects(
      stateAt(2, { intel: 0 }),
      action('A2-INTERCEPT', 2),
    ).state
    expect(noSource.intel).toBe(1)
    expect(noSource.intelTags).toEqual(['route'])

    const withSource = resolveActionEffects(
      stateAt(2, { intel: 1, intelSources: ['scout'] }),
      action('A2-INTERCEPT', 2),
    ).state
    expect(withSource.intel).toBe(2)
    expect(withSource.intelTags).toEqual(['reject', 'route'])

    const bribe = resolveActionEffects(stateAt(2, {}), action('A2-BRIBE', 2)).state
    expect(bribe).toMatchObject({ supply: 53, zhaoAlert: 1, intel: 1 })
    expect(bribe.intelTags).toEqual(['reject', 'camp'])
  })

  it('applies the R3 columnMoving discount to all three options and resets it', () => {
    const base = stateAt(3, { supply: 50, morale: 55, zhaoConfidence: 40, columnMoving: true })

    const rush = resolveActionEffects(base, action('A3-RUSH', 3)).state
    expect(rush).toMatchObject({ supply: 46, morale: 51, zhaoConfidence: 43, columnMoving: false })
    expect(rush.arriveEarly).toBe(true)
    expect(rush.hanMain.zone).toBe('pass')

    const steady = resolveActionEffects(base, action('A3-STEADY', 3)).state
    expect(steady).toMatchObject({ supply: 50, morale: 55, zhaoConfidence: 38, columnMoving: false })

    const split = resolveActionEffects(base, action('A3-SPLIT', 3)).state
    expect(split).toMatchObject({ supply: 48, morale: 53, supplyLineSecured: true })
    expect(split.hanMain.strength).toBe(2)
    expect(split.hanCavalry.strength).toBe(2)
    expect(split.hanMain.zone).toBe('pass')
  })

  it('applies formation rows and the weakness intel tier', () => {
    const backwater = resolveActionEffects(stateAt(4, {}), action('A4-BACKWATER', 4)).state
    expect(backwater.hanMain).toMatchObject({ formation: '背水', noRetreat: true, zone: 'bank' })
    expect(backwater.zhaoConfidence).toBe(48)

    const half = resolveActionEffects(stateAt(4, {}), action('A4-HALF', 4)).state
    expect(half).toMatchObject({ supply: 59, morale: 54, zhaoConfidence: 42 })

    const withoutIntel = resolveActionEffects(
      stateAt(5, { hanMain: BACKWATER, intel: 0 }),
      action('A5-WEAKNESS', 5),
    ).state
    expect(withoutIntel.zhaoConfidence).toBe(52)
    expect(withoutIntel.morale).toBe(50)

    const withIntel = resolveActionEffects(
      stateAt(5, { hanMain: BACKWATER, intel: 2 }),
      action('A5-WEAKNESS', 5),
    ).state
    expect(withIntel.zhaoConfidence).toBe(57)
    expect(withIntel.hanShowedWeakness).toBe(true)
  })

  it('settles the R6 early sortie as a forced failure', () => {
    const result = resolveActionEffects(
      stateAt(6, { supply: 40, hanMain: BACKWATER }),
      action('A6-STORM', 6),
    ).state

    expect(result.supply).toBe(37)
    expect(result.zhaoCamp.retaken).toBe(true)
    expect(result.zhaoCamp.captured).toBe(false)
    expect(result.hanCavalry.strength).toBe(1)
    expect(result.hanCavalry.committed).toBe(false)
    expect(result.hanCavalry.zone).toBe('hills')
  })

  it('applies the R7 retreat variants and the unconditional charge line loss', () => {
    const withdraw = resolveActionEffects(
      stateAt(7, { hanMain: FULL_MAIN, zhaoSortie: 'full' }),
      action('A7-WITHDRAW', 7),
    ).state
    expect(withdraw.morale).toBe(47)
    expect(withdraw.zhaoMain.zone).toBe('bank')

    const hold = resolveActionEffects(
      stateAt(7, { hanMain: FULL_MAIN, zhaoSortie: 'full' }),
      action('A7-HOLD', 7),
    ).state
    expect(hold.morale).toBe(51)
    expect(hold.zhaoMain.depth).toBe(0)

    const charge = resolveActionEffects(
      stateAt(7, {
        hanMain: FULL_MAIN,
        zhaoSortie: 'full',
        zhaoMain: { engaged: true, zone: 'bank', depth: 2, strength: 6 },
      }),
      action('A7-CHARGE', 7),
    ).state
    expect(charge.morale).toBe(45)
    expect(charge.zhaoMain.strength).toBe(5)
    expect(charge.zhaoMain.depth).toBe(1)
  })

  it('applies the R8 commitment rows', () => {
    const earlyCommit = resolveActionEffects(
      stateAt(8, {
        supply: 50,
        zhaoSortie: 'full',
        zhaoMain: { engaged: true, zone: 'bank', depth: 0 },
        hanCavalry: { committed: false, strength: 3 },
      }),
      action('A8-COMMIT-NOW', 8),
    ).state
    expect(earlyCommit.supply).toBe(48)
    expect(earlyCommit.hanCavalry.committed).toBe(true)
    expect(earlyCommit.hanCavalry.strength).toBe(1)
    expect(earlyCommit.hanCavalry.zone).toBe('hills')

    const burn = resolveActionEffects(
      stateAt(8, {
        supply: 40,
        zhaoSortie: 'full',
        zhaoCamp: { guard: 3 },
        hanCavalry: { committed: false, strength: 3 },
      }),
      action('A8-BURN', 8),
    ).state
    expect(burn.supply).toBe(46)
    expect(burn.zhaoCamp.guard).toBe(2)
    expect(burn.hanCavalry.strength).toBe(2)
    expect(burn.splitRaid).toBe(true)
    expect(burn.zhaoTurnedEarly).toBe(true)
  })

  it('resolves the R9 flagtower with the depth-2 discount', () => {
    const result = resolveActionEffects(
      campReady({ supply: 30, zhaoCamp: { guard: 1 } }),
      action('A9-FLAGTOWER', 9),
    ).state

    expect(result.supply).toBe(35)
    expect(result.morale).toBe(67)
    expect(result.hanCavalry.strength).toBe(3)
    expect(result.hanCavalry.zone).toBe('camp')
    expect(result.zhaoCamp.captured).toBe(true)
    expect(result.zhaoMain.cutOff).toBe(true)
    expect(result.zhaoMain.strength).toBe(1)
    expect(result.flagCap).toBe('none')
  })

  it('resolves the R9 gate and fire variants', () => {
    const gate = resolveActionEffects(
      campReady({ supply: 30, morale: 55, zhaoCamp: { guard: 2 } }),
      action('A9-GATE', 9),
    ).state
    expect(gate.flagCap).toBe('partial')
    expect(gate.hanCavalry.strength).toBe(2)
    expect(gate.morale).toBe(63)
    expect(gate.supply).toBe(35)

    const fire = resolveActionEffects(
      campReady({ supply: 30, morale: 55, zhaoCamp: { guard: 3 } }),
      action('A9-FIRE', 9),
    ).state
    expect(fire.zhaoCamp.guard).toBe(2)
    expect(fire.hanCavalry.strength).toBe(3)
    expect(fire.granaryBurned).toBe(true)
    expect(fire.zhaoTurnedEarly).toBe(true)
    expect(fire.zhaoCamp.captured).toBe(true)
    expect(fire.flagCap).toBe('partial')
    expect(fire.supply).toBe(27)
    expect(fire.morale).toBe(57)
  })

  it('applies the R10 flag rows and the call surrender row', () => {
    const all = resolveActionEffects(
      stateAt(10, { supply: 30, morale: 40, zhaoCamp: { captured: true, guard: 1 } }),
      action('A10-FLAG-ALL', 10),
    ).state
    expect(all).toMatchObject({ supply: 29, morale: 50 })
    expect(all.zhaoCamp.flag).toBe('full')

    const part = resolveActionEffects(
      stateAt(10, { supply: 30, morale: 40, zhaoCamp: { captured: true, guard: 1 } }),
      action('A10-FLAG-PART', 10),
    ).state
    expect(part.supply).toBe(30) // P1-1 / N-4: half-flag costs 0 supply
    expect(part.zhaoCamp.flag).toBe('partial')
    expect(part.morale).toBe(45)

    const call = resolveActionEffects(
      stateAt(10, {
        supply: 30,
        morale: 40,
        intel: 2,
        zhaoCamp: { captured: true, guard: 1 },
        zhaoMain: { engaged: true, zone: 'bank', strength: 4 },
      }),
      action('A10-CALL', 10),
    ).state
    expect(call.morale).toBe(47)
    expect(call.zhaoMain.strength).toBe(3)
    expect(call.zhaoCamp.flag).toBe('partial')
  })

  it('applies the R10 storm as a pyrrhic-only capture (N-2)', () => {
    const success = resolveActionEffects(
      stateAt(10, {
        supply: 30,
        morale: 40,
        hanMain: { strength: 3, formation: '背水', engaged: true },
        zhaoMain: { engaged: true, zone: 'bank', strength: 6, committed: true },
        zhaoCamp: { captured: false, guard: 2 },
      }),
      action('A10-STORM', 10),
    ).state
    expect(success.zhaoCamp.captured).toBe(true)
    expect(success.zhaoCamp.flag).toBe('partial')
    expect(success.flagCap).toBe('partial')
    expect(success.zhaoMain.routed).toBe(true)
    expect(success.zhaoMain.strength).toBe(3)
    expect(success.hanMain.strength).toBe(2)
    expect(success.supply).toBe(29)
    expect(success.morale).toBe(38)

    const failure = resolveActionEffects(
      stateAt(10, {
        supply: 30,
        morale: 40,
        hanMain: { strength: 3 },
        zhaoMain: { engaged: true, zone: 'bank', strength: 6 },
        zhaoCamp: { captured: false, guard: 3 },
      }),
      action('A10-STORM', 10),
    ).state
    expect(failure.zhaoCamp.captured).toBe(false)
    expect(failure.zhaoMain.routed).toBe(false)
    expect(failure.hanMain.strength).toBe(2)
    expect(failure.supply).toBe(27)
    expect(failure.morale).toBe(34)
  })

  it('applies the R11 rows through the shared outcome writer', () => {
    const pincer = resolveActionEffects(
      stateAt(11, {
        supply: 30,
        morale: 55,
        hanMain: FULL_MAIN,
        hanCavalry: { committed: true, strength: 3, zone: 'camp' },
        zhaoMain: { engaged: true, zone: 'bank', strength: 2 },
        zhaoCamp: { captured: true, flag: 'full', guard: 1 },
        intel: 2,
        zhaoSortie: 'full',
      }),
      action('A11-PINCER', 11),
    ).state
    expect(pincer.battleOutcome).toBe('historical')
    expect(pincer.zhaoMain.routed).toBe(true)
    expect(pincer.zhaoMain.escaped).toBe(false)

    const gap = resolveActionEffects(
      stateAt(11, {
        supply: 30,
        morale: 55,
        zhaoMain: { engaged: true, zone: 'bank', strength: 3 },
        zhaoCamp: { captured: true, flag: 'partial', guard: 1 },
      }),
      action('A11-GAP', 11),
    ).state
    expect(gap.zhaoMain.escaped).toBe(true)
    expect(gap.battleOutcome).toBe('pyrrhic')

    const pursue = resolveActionEffects(
      stateAt(11, {
        supply: 30,
        morale: 55,
        zhaoMain: { engaged: true, zone: 'bank', strength: 3 },
        zhaoCamp: { captured: true, flag: 'full', guard: 1 },
      }),
      action('A11-PURSUE', 11),
    ).state
    expect(pursue.zhaoMain.routed).toBe(false)
    expect(pursue.battleOutcome).toBe('defeat')
  })

  it('applies the siege rows with their maintenance split', () => {
    const secured = siegeReady(9, { supplyLineSecured: true, supply: 40 })
    const save = resolveActionEffects(secured, action('S-NIGHT-SAVE', 9)).state
    expect(save.supply).toBe(40)
    expect(save.morale).toBe(52)
    expect(save.zhaoAlert).toBe(1)

    const ignore = resolveActionEffects(siegeReady(9, { supply: 40 }), action('S-NIGHT-IGNORE', 9)).state
    expect(ignore.supply).toBe(37)
    expect(ignore.morale).toBe(53)

    const trap = resolveActionEffects(
      siegeReady(9, { supply: 40, zhaoCamp: { guard: 1 } }),
      action('S-NIGHT-TRAP', 9),
    ).state
    expect(trap.supply).toBe(39)
    expect(trap.morale).toBe(51)
    expect(trap.zhaoCamp.guard).toBe(1)

    const burn = resolveActionEffects(
      siegeReady(8, { supply: 40, zhaoCamp: { guard: 3 }, hanCavalry: { strength: 3 } }),
      action('S-BURN', 8),
    ).state
    expect(burn.supply).toBe(46)
    expect(burn.zhaoCamp.guard).toBe(2)
    expect(burn.hanCavalry.strength).toBe(2)
    expect(burn.splitRaid).toBe(true)
    expect(burn.zhaoTurnedEarly).toBe(false)

    const storm = resolveActionEffects(
      siegeReady(10, {
        supply: 30,
        morale: 45,
        hanMain: { strength: 3, formation: '据险' },
        zhaoCamp: { guard: 2 },
      }),
      action('S-STORM', 10),
    ).state
    expect(storm.zhaoCamp.captured).toBe(true)
    expect(storm.zhaoCamp.flag).toBe('partial')
    expect(storm.zhaoMain.routed).toBe(true)
    expect(storm.zhaoMain.strength).toBe(3)
    expect(storm.supply).toBe(29)
    expect(storm.morale).toBe(43)
  })

  it('writes R12 attribution only through the resolution step', () => {
    const at12 = stateAt(12, { phase: 'attribution', battleOutcome: 'historical', intel: 2 })
    const result = resolveActionEffects(at12, action('A12-FORESIGHT', 12)).state
    expect(result.reportAttribution).toBe('foresight')
    expect(result.score).toBeNull()
    expect(result.battleOutcome).toBe('historical')
  })
})
