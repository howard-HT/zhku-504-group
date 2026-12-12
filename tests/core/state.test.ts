import { describe, expect, it } from 'vitest'
import { appendEvent, createEvent, ENGINE_REASON_KEYS } from '../../src/core/events'
import {
  advanceTurn,
  assertStateInvariants,
  beginTurn,
  createInitialState,
  endTurn,
  StateWriteError,
  updateState,
  writeField,
  type PatchResult,
  type StateWriteCode,
} from '../../src/core/state'
import { GAME_STATE_VERSION, TOTAL_TURNS, type GameState } from '../../src/core/types'

function expectWriteError(run: () => unknown, code: StateWriteCode): void {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(StateWriteError)
    expect((error as StateWriteError).code).toBe(code)
    return
  }
  throw new Error(`expected StateWriteError with code ${code}`)
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value)
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child)
    }
  }
  return value
}

/** Run `count` full maintenance turns starting from R1. */
function runMaintenanceTurns(count: number): GameState {
  let state: GameState = beginTurn(createInitialState()).state
  for (let turn = 0; turn < count; turn += 1) {
    state = endTurn(state).state
  }
  return state
}

describe('createInitialState', () => {
  it('matches T2 §10 + T4 §9.1 defaults exactly', () => {
    expect(createInitialState()).toEqual({
      version: 1,
      turnIndex: 1,
      phase: 'brief',
      supply: 60,
      morale: 55,
      intel: 0,
      intelSources: [],
      intelTags: [],
      zhaoConfidence: 40,
      zhaoAlert: 0,
      zhaoSortie: null,
      gateScore: null,
      hanMain: {
        zone: 'approach',
        strength: 3,
        formation: null,
        noRetreat: false,
        engaged: false,
        lineHeld: false,
      },
      hanCavalry: {
        zone: 'hills',
        strength: 3,
        hidden: true,
        committed: false,
        status: 'intact',
      },
      zhaoMain: {
        zone: 'camp',
        strength: 6,
        depth: 0,
        committed: false,
        engaged: false,
        routed: false,
        escaped: false,
        cutOff: false,
      },
      zhaoCamp: {
        guard: 3,
        captured: false,
        retaken: false,
        flag: 'none',
      },
      supplyLineSecured: false,
      hanShowedWeakness: false,
      hanHiddenBanner: false,
      arriveEarly: false,
      siegeBranch: false,
      failureLocked: null,
      battleOutcome: null,
      reportAttribution: null,
      earlyEnd: false,
      columnMoving: false,
      flagCap: 'none',
      zhaoTurnedEarly: false,
      splitRaid: false,
      granaryBurned: false,
      score: null,
      log: [],
    })
    expect(createInitialState().version).toBe(GAME_STATE_VERSION)
    expect(createInitialState().turnIndex).toBe(1)
  })

  it('returns fresh objects and arrays on every call', () => {
    const first = createInitialState()
    const second = createInitialState()

    expect(first).not.toBe(second)
    expect(first.log).not.toBe(second.log)
    expect(first.hanMain).not.toBe(second.hanMain)
    expect(first.intelSources).not.toBe(second.intelSources)
  })
})

describe('writeField', () => {
  it('writes one field immutably and appends one event', () => {
    const state = createInitialState()

    const result = writeField(state, 'supply', 40, 'TEST_WRITE')

    expect(result.state.supply).toBe(40)
    expect(state.supply).toBe(60)
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toEqual({
      turnIndex: 1,
      phase: 'brief',
      field: 'supply',
      oldValue: 60,
      newValue: 40,
      reasonKey: 'TEST_WRITE',
    })
    expect(result.state.log).toEqual(result.events)
  })

  it('clamps numeric fields in the write layer', () => {
    const state = createInitialState()

    expect(writeField(state, 'supply', 150, 'TEST').state.supply).toBe(100)
    expect(writeField(state, 'morale', -10, 'TEST').state.morale).toBe(0)
    expect(writeField(state, 'zhaoMain.depth', 9, 'TEST').state.zhaoMain.depth).toBe(2)
    expect(writeField(state, 'zhaoMain.strength', -2, 'TEST').state.zhaoMain.strength).toBe(0)
    expect(writeField(state, 'zhaoAlert', 5, 'TEST').state.zhaoAlert).toBe(2)
    expect(writeField(state, 'hanMain.strength', 7, 'TEST').state.hanMain.strength).toBe(3)
  })

  it('rejects invalid values and unknown fields', () => {
    const state = createInitialState()

    expectWriteError(() => writeField(state, 'phase', 'nope' as never, 'TEST'), 'invalid-value')
    expectWriteError(() => writeField(state, 'supply', 1.5, 'TEST'), 'invalid-value')
    expectWriteError(() => writeField(state, 'notAField' as never, 1, 'TEST'), 'invalid-field')
    expect(() => writeField(state, 'supply', 50, '')).toThrow(/reasonKey/)
  })

  it('rejects unknown patch fields instead of silently ignoring them', () => {
    const state = createInitialState()

    expectWriteError(
      () => updateState(state, { mystery: 1 } as never, 'TEST'),
      'invalid-field',
    )
    expectWriteError(
      () => updateState(state, { zhaoMain: { mystery: 1 } } as never, 'TEST'),
      'invalid-field',
    )
  })

  it('updates a nested field without touching its siblings', () => {
    const state = createInitialState()

    const result = writeField(state, 'zhaoMain.depth', 2, 'TEST_DEPTH')

    expect(result.state.zhaoMain.depth).toBe(2)
    expect(result.state.zhaoMain.strength).toBe(6)
    expect(result.state.zhaoMain.zone).toBe('camp')
    expect(state.zhaoMain.depth).toBe(0)
    expect(result.state.hanMain).toBe(state.hanMain)
  })

  it('does not mutate a deeply frozen state', () => {
    const state = deepFreeze(createInitialState())

    const result = updateState(state, { supply: 50, hanMain: { engaged: true } }, 'TEST_FROZEN')

    expect(state.supply).toBe(60)
    expect(state.hanMain.engaged).toBe(false)
    expect(result.state.supply).toBe(50)
    expect(result.state.hanMain.engaged).toBe(true)
    expect(result.state).not.toBe(state)
  })
})

describe('updateState', () => {
  it('applies a patch in a deterministic field order', () => {
    const state = createInitialState()

    const result = updateState(
      state,
      { morale: 60, supply: 50, hanMain: { engaged: true } },
      'TEST_PATCH',
    )

    expect(result.events.map((event) => event.field)).toEqual([
      'supply',
      'morale',
      'hanMain.engaged',
    ])
    expect(result.state.hanMain.engaged).toBe(true)
    expect(state.hanMain.engaged).toBe(false)
  })

  it('enforces the T2 structural invariants', () => {
    expectWriteError(
      () => updateState(createInitialState(), { zhaoCamp: { flag: 'full' } }, 'TEST'),
      'invariant',
    )
    expectWriteError(
      () => updateState(createInitialState(), { zhaoMain: { routed: true } }, 'TEST'),
      'invariant',
    )
    expectWriteError(
      () => updateState(createInitialState(), { hanCavalry: { zone: 'camp' } }, 'TEST'),
      'invariant',
    )

    const valid = updateState(
      createInitialState(),
      {
        zhaoCamp: { captured: true, flag: 'full' },
        zhaoMain: { engaged: true, routed: true },
        hanCavalry: { committed: true, zone: 'camp' },
      },
      'TEST_VALID',
    )

    expect(valid.state.zhaoCamp.flag).toBe('full')
    expect(valid.state.zhaoMain.routed).toBe(true)
    expect(valid.state.hanCavalry.zone).toBe('camp')
    expect(valid.state.log).toHaveLength(6)
  })

  it('validates the state passed to assertStateInvariants', () => {
    expect(() => assertStateInvariants(createInitialState())).not.toThrow()
  })
})

describe('turn maintenance', () => {
  it('starts a turn by moving brief -> decision', () => {
    const state = createInitialState()

    const started = beginTurn(state)

    expect(started.state.phase).toBe('decision')
    expect(started.events).toEqual([
      {
        turnIndex: 1,
        phase: 'brief',
        field: 'phase',
        oldValue: 'brief',
        newValue: 'decision',
        reasonKey: ENGINE_REASON_KEYS.TURN_BEGIN,
      },
    ])

    const again = beginTurn(started.state)
    expect(again.state).toBe(started.state)
    expect(again.events).toHaveLength(0)
  })

  it('spends 2 supply and advances one turn', () => {
    const state = beginTurn(createInitialState()).state

    const result = endTurn(state)

    expect(result.state.turnIndex).toBe(2)
    expect(result.state.supply).toBe(58)
    expect(result.state.phase).toBe('brief')
    expect(result.events.map((event) => event.field)).toEqual([
      'supply',
      'phase',
      'turnIndex',
    ])
    expect(result.events.map((event) => event.reasonKey)).toEqual([
      ENGINE_REASON_KEYS.MAINTENANCE,
      ENGINE_REASON_KEYS.TURN_ADVANCE,
      ENGINE_REASON_KEYS.TURN_ADVANCE,
    ])
    expect(result.events[0]).toMatchObject({ oldValue: 60, newValue: 58 })
    expect(state.supply).toBe(60)
    expect(state.turnIndex).toBe(1)
  })

  it('spends only 1 supply when the supply line is secured', () => {
    const secured = updateState(
      createInitialState(),
      { supplyLineSecured: true },
      'TEST_LINE',
    ).state

    expect(endTurn(secured).state.supply).toBe(59)
  })

  it('clamps supply at zero and still advances the turn', () => {
    const low = updateState(createInitialState(), { supply: 1 }, 'TEST_LOW').state

    const result = endTurn(low)

    expect(result.state.supply).toBe(0)
    expect(result.state.turnIndex).toBe(2)
    expect(result.events[0]).toMatchObject({ field: 'supply', oldValue: 1, newValue: 0 })
  })

  it('advances turnIndex 1 -> 12 and enters the attribution phase at R12', () => {
    const at12 = runMaintenanceTurns(11)

    expect(at12.turnIndex).toBe(TOTAL_TURNS)
    expect(at12.phase).toBe('attribution')
    expect(at12.supply).toBe(60 - 2 * 11)

    const phaseEvents = at12.log.filter((event) => event.field === 'phase')
    expect(phaseEvents.at(-1)).toMatchObject({
      turnIndex: 11,
      oldValue: 'brief',
      newValue: 'attribution',
    })
  })

  it('does not run maintenance or advance past R12', () => {
    const at12 = runMaintenanceTurns(11)
    const before = at12.log.length

    const ending = endTurn(at12)
    const advance = advanceTurn(at12)
    const begin = beginTurn(at12)

    expect(ending.state).toBe(at12)
    expect(ending.events).toHaveLength(0)
    expect(advance.state).toBe(at12)
    expect(advance.events).toHaveLength(0)
    expect(begin.state).toBe(at12)
    expect(begin.events).toHaveLength(0)
    expect(at12.log).toHaveLength(before)
  })

  it('does not let advanceTurn exceed the final turn', () => {
    let state: GameState = createInitialState()
    for (let turn = 1; turn < TOTAL_TURNS; turn += 1) {
      state = advanceTurn(state).state
    }

    expect(state.turnIndex).toBe(TOTAL_TURNS)
    expect(advanceTurn(state).state.turnIndex).toBe(TOTAL_TURNS)
  })
})

describe('R12 write protection', () => {
  const at12 = runMaintenanceTurns(11)

  it('refuses combat/resource writes at R12', () => {
    expectWriteError(() => updateState(at12, { supply: 50 }, 'TEST_R12'), 'r12-protected')
    expectWriteError(() => updateState(at12, { morale: 50 }, 'TEST_R12'), 'r12-protected')
    expectWriteError(
      () => updateState(at12, { zhaoMain: { strength: 1 } }, 'TEST_R12'),
      'r12-protected',
    )
    expectWriteError(() => writeField(at12, 'phase', 'ended', 'TEST_R12'), 'r12-protected')
    expectWriteError(() => writeField(at12, 'supply', 38, 'TEST_R12'), 'r12-protected')
  })

  it('allows reportAttribution and score exactly once', () => {
    const attributed = updateState(
      at12,
      { reportAttribution: 'cavalry' },
      ENGINE_REASON_KEYS.ATTRIBUTION,
    )

    expect(attributed.state.reportAttribution).toBe('cavalry')
    expect(attributed.events).toHaveLength(1)
    expect(attributed.events[0]).toMatchObject({
      field: 'reportAttribution',
      oldValue: null,
      newValue: 'cavalry',
      reasonKey: ENGINE_REASON_KEYS.ATTRIBUTION,
    })

    expectWriteError(
      () => updateState(attributed.state, { reportAttribution: 'foresight' }, 'TEST_R12'),
      'immutable-attribution',
    )

    const scored = updateState(
      at12,
      {
        score: { prepare: 40, cost: 30, attribution: 25, total: 95, grade: '甲' },
      },
      'TEST_SCORE',
    )
    expect(scored.state.score).toEqual({
      prepare: 40,
      cost: 30,
      attribution: 25,
      total: 95,
      grade: '甲',
    })
    expect(scored.events).toHaveLength(1)
    expect(scored.events[0].field).toBe('score')
  })

  it('allows log-only appends at R12', () => {
    const event = createEvent(at12, 'score', null, null, 'TEST_LOG_ONLY')

    const next = appendEvent(at12, event)

    expect(next.log).toEqual([...at12.log, event])
    expect(at12.log).not.toContain(event)
  })

  it('still allows a no-op read of the R12 state', () => {
    const result: PatchResult = updateState(at12, {}, 'TEST_EMPTY')

    expect(result.state).toBe(at12)
    expect(result.events).toHaveLength(0)
  })
})

describe('write-once fields', () => {
  it('writes battleOutcome once and rejects a second write', () => {
    const at11 = runMaintenanceTurns(10)

    const written = writeField(at11, 'battleOutcome', 'defeat', 'TEST_BATTLE')

    expect(written.state.battleOutcome).toBe('defeat')

    expectWriteError(
      () => writeField(written.state, 'battleOutcome', 'historical', 'TEST_BATTLE'),
      'immutable-outcome',
    )
    expectWriteError(
      () => writeField(written.state, 'battleOutcome', 'defeat', 'TEST_BATTLE'),
      'immutable-outcome',
    )
  })
})
