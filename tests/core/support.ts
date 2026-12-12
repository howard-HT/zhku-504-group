/**
 * T12 test support: shared fixtures for the reducer, AI, camp, outcome and
 * vector suites. Not a test file (no `.test.ts` suffix).
 */
import { expect } from 'vitest'
import { applyAction, ApplyActionError, type ApplyActionCode } from '../../src/core/reducer'
import {
  beginTurn,
  createInitialState,
  updateState,
  writeField,
  type StatePatch,
} from '../../src/core/state'
import type { Action, ActionId, GameState } from '../../src/core/types'

export function action(id: ActionId, turnIndex: number): Action {
  return { id, turnIndex }
}

/** Play a scripted id list from a fresh game, beginning each turn. */
export function play(ids: readonly ActionId[], from: GameState = createInitialState()): GameState {
  let state = from
  for (const id of ids) {
    state = beginTurn(state).state
    state = applyAction(state, action(id, state.turnIndex)).state
  }
  return state
}

/**
 * Build a fixture at `turnIndex`. Fields are applied while the state is still
 * on turn 1, then the turn counter is written last, so R12's write protection
 * never rejects the setup.
 */
export function stateAt(turnIndex: number, patch: StatePatch = {}): GameState {
  const built = updateState(createInitialState(), patch, 'TEST_SETUP').state
  if (built.turnIndex === turnIndex) return built
  return writeField(built, 'turnIndex', turnIndex, 'TEST_SETUP').state
}

export function mergePatch(base: StatePatch, patch: StatePatch): StatePatch {
  return {
    ...base,
    ...patch,
    hanMain: { ...base.hanMain, ...patch.hanMain },
    hanCavalry: { ...base.hanCavalry, ...patch.hanCavalry },
    zhaoMain: { ...base.zhaoMain, ...patch.zhaoMain },
    zhaoCamp: { ...base.zhaoCamp, ...patch.zhaoCamp },
  }
}

/** A main-branch state ready for R9 camp-attack tests. */
export function campReady(patch: StatePatch = {}): GameState {
  return stateAt(
    9,
    mergePatch(
      {
        zhaoSortie: 'full',
        hanMain: {
          formation: '背水',
          noRetreat: true,
          zone: 'bank',
          engaged: true,
          lineHeld: true,
          strength: 3,
        },
        hanCavalry: { committed: true, strength: 3, zone: 'hills', status: 'intact' },
        zhaoMain: { zone: 'bank', engaged: true, committed: true, strength: 2, depth: 2 },
        zhaoCamp: { guard: 1 },
      },
      patch,
    ),
  )
}

/** A siege-branch state ready for R7-R10 `S-*` tests. */
export function siegeReady(turnIndex: number, patch: StatePatch = {}): GameState {
  return stateAt(
    turnIndex,
    mergePatch(
      {
        zhaoSortie: 'none',
        siegeBranch: true,
        zhaoConfidence: 30,
        gateScore: 30,
        hanMain: {
          formation: '据险',
          noRetreat: false,
          zone: 'bank',
          engaged: false,
          lineHeld: false,
          strength: 3,
        },
        zhaoCamp: { guard: 3 },
        zhaoMain: { zone: 'camp', engaged: false, committed: false, strength: 6, depth: 0 },
      },
      patch,
    ),
  )
}

export function expectActionError(run: () => unknown, code: ApplyActionCode): void {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(ApplyActionError)
    expect((error as ApplyActionError).code).toBe(code)
    return
  }
  throw new Error(`expected ApplyActionError with code ${code}`)
}
