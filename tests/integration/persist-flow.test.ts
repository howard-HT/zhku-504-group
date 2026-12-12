/**
 * T15 integration: the T10 save/load contract across a real 12-turn run.
 *
 * The core suites already prove every rule in isolation; this suite proves the
 * thing the integrated UI relies on: at every decision point of the TV1
 * historical run and at an early failure, `saveGame` succeeds and `loadGame`
 * returns an identical state. No DOM, React or Electron is involved.
 */
import { describe, expect, it } from 'vitest'
import { applyAction } from '../../src/core/reducer'
import {
  clearSave,
  loadGame,
  saveGame,
  SAVE_STORAGE_KEY,
  type KeyValueStorage,
} from '../../src/core/persist'
import { beginTurn, createInitialState } from '../../src/core/state'
import type { ActionId, GameState } from '../../src/core/types'
import { action } from '../core/support'

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }
}

const TV1: readonly ActionId[] = [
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

/** Early failure: the cavalry is destroyed at R9 and the game jumps to R12. */
const EARLY_FAIL: readonly ActionId[] = [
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

function assertRoundTrip(storage: MemoryStorage, state: GameState): void {
  const saved = saveGame(state, storage)
  expect(saved.ok, 'every decision state must be saveable').toBe(true)
  const loaded = loadGame(storage)
  expect(loaded.ok, 'a save written by saveGame must load').toBe(true)
  if (loaded.ok && saved.ok) {
    expect(loaded.savedAt).toBe(saved.savedAt)
    expect(loaded.state).toEqual(state)
  }
}

describe('save/load across a complete run', () => {
  it('round-trips TV1 at every decision point, including the R12 attribution', () => {
    const storage = new MemoryStorage()
    let state = beginTurn(createInitialState()).state

    for (const id of TV1) {
      assertRoundTrip(storage, state)
      state = applyAction(state, action(id, state.turnIndex)).state
      if (state.turnIndex < 12) state = beginTurn(state).state
    }

    expect(state.turnIndex).toBe(12)
    expect(state.reportAttribution).toBe('foresight')
    expect(state.battleOutcome).toBe('historical')
    expect(state.score?.total).toBe(95)
    // The finished review state is also restorable (debrief after reload).
    assertRoundTrip(storage, state)
  })

  it('round-trips the early-end failure state that jumps to R12', () => {
    const storage = new MemoryStorage()
    let state = beginTurn(createInitialState()).state
    for (const id of EARLY_FAIL) {
      state = applyAction(state, action(id, state.turnIndex)).state
      if (state.turnIndex < 12) state = beginTurn(state).state
    }

    expect(state.turnIndex).toBe(12)
    expect(state.phase).toBe('attribution')
    expect(state.earlyEnd).toBe(true)
    expect(state.battleOutcome).toBe('defeat')
    expect(state.failureLocked).toBe('cavalry')
    assertRoundTrip(storage, state)
  })

  it('reports damaged saves as typed errors and clears only on reset', () => {
    const storage = new MemoryStorage()

    storage.setItem(SAVE_STORAGE_KEY, '{not json')
    const invalidJson = loadGame(storage)
    expect(invalidJson.ok).toBe(false)
    if (!invalidJson.ok) expect(invalidJson.error.code).toBe('invalid-json')

    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ version: 1, savedAt: new Date().toISOString(), state: { version: 1 } }),
    )
    const invalidShape = loadGame(storage)
    expect(invalidShape.ok).toBe(false)
    if (!invalidShape.ok) expect(invalidShape.error.code).toBe('invalid-shape')

    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ version: 2, savedAt: new Date().toISOString(), state: {} }),
    )
    const mismatch = loadGame(storage)
    expect(mismatch.ok).toBe(false)
    if (!mismatch.ok) expect(mismatch.error.code).toBe('version-mismatch')

    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    clearSave(storage)
    const missing = loadGame(storage)
    expect(missing.ok).toBe(false)
    if (!missing.ok) expect(missing.error.code).toBe('no-save')
  })
})
