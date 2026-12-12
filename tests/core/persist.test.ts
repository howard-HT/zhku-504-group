import { describe, expect, it } from 'vitest'
import { beginTurn, createInitialState, endTurn, updateState } from '../../src/core/state'
import {
  clearSave,
  loadGame,
  saveGame,
  SAVE_STORAGE_KEY,
  type KeyValueStorage,
  type SaveEnvelope,
} from '../../src/core/persist'
import type { GameState } from '../../src/core/types'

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

  has(key: string): boolean {
    return this.values.has(key)
  }
}

function savedEnvelope(storage: MemoryStorage): SaveEnvelope {
  const raw = storage.getItem(SAVE_STORAGE_KEY)
  if (raw === null) throw new Error('expected a save payload')
  return JSON.parse(raw) as SaveEnvelope
}

function expectLoadError(result: ReturnType<typeof loadGame>, code: string): void {
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.error.code).toBe(code)
    expect(result.error.message.length).toBeGreaterThan(0)
  }
}

function stateAfterOneTurn(): GameState {
  const started = beginTurn(createInitialState()).state
  const ended = endTurn(started).state
  return updateState(ended, { morale: 50 }, 'TEST_MORALE').state
}

describe('saveGame', () => {
  it('writes a versioned envelope with the complete state and a timestamp', () => {
    const storage = new MemoryStorage()
    const state = createInitialState()

    const result = saveGame(state, storage)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(Number.isNaN(Date.parse(result.savedAt))).toBe(false)
    }

    const envelope = savedEnvelope(storage)
    expect(envelope.version).toBe(1)
    expect(Number.isNaN(Date.parse(envelope.savedAt))).toBe(false)
    expect(envelope.state).toEqual(state)
    expect(SAVE_STORAGE_KEY).toBe('beishui.save.v1')
  })

  it('reports storage-unavailable when no storage exists', () => {
    const result = saveGame(createInitialState())

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('storage-unavailable')
    }
  })

  it('reports invalid-state instead of writing a broken state', () => {
    const storage = new MemoryStorage()
    const broken: GameState = {
      ...createInitialState(),
      zhaoCamp: { ...createInitialState().zhaoCamp, flag: 'full' },
    }

    const result = saveGame(broken, storage)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('invalid-state')
    }
    expect(storage.has(SAVE_STORAGE_KEY)).toBe(false)
  })

  it('reports write-failed when storage rejects the write', () => {
    const storage: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded')
      },
      removeItem: () => undefined,
    }

    const result = saveGame(createInitialState(), storage)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('write-failed')
      expect(result.error.message).toMatch(/quota exceeded/)
    }
  })
})

describe('loadGame', () => {
  it('round-trips the exact state, including the event log', () => {
    const storage = new MemoryStorage()
    const state = stateAfterOneTurn()
    expect(state.log.length).toBeGreaterThan(0)

    expect(saveGame(state, storage).ok).toBe(true)

    const loaded = loadGame(storage)

    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      expect(loaded.state).toEqual(state)
      expect(loaded.state.log).toEqual(state.log)
      expect(loaded.savedAt).toBe(savedEnvelope(storage).savedAt)
    }
  })

  it('round-trips a terminal attribution state with a score', () => {
    const storage = new MemoryStorage()
    let state = beginTurn(createInitialState()).state
    for (let turn = 1; turn < 12; turn += 1) {
      state = beginTurn(endTurn(state).state).state
    }
    state = updateState(
      state,
      {
        reportAttribution: 'cavalry',
        score: { prepare: 40, cost: 30, attribution: 25, total: 95, grade: '甲' },
      },
      'TEST_ATTR',
    ).state

    expect(state.turnIndex).toBe(12)
    expect(saveGame(state, storage).ok).toBe(true)

    const loaded = loadGame(storage)

    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      expect(loaded.state).toEqual(state)
      expect(loaded.state.reportAttribution).toBe('cavalry')
      expect(loaded.state.score?.total).toBe(95)
      expect(loaded.state.log.at(-1)?.field).toBe('score')
    }
  })

  it('returns no-save for an empty storage', () => {
    expectLoadError(loadGame(new MemoryStorage()), 'no-save')
  })

  it('returns storage-unavailable without a storage engine', () => {
    expectLoadError(loadGame(), 'storage-unavailable')
  })

  it('returns storage-unavailable when reading throws', () => {
    const storage: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    }

    expectLoadError(loadGame(storage), 'storage-unavailable')
  })

  it('rejects malformed JSON without throwing', () => {
    const storage = new MemoryStorage()
    storage.setItem(SAVE_STORAGE_KEY, '{"version":1,')

    expectLoadError(loadGame(storage), 'invalid-json')
  })

  it('rejects a non-object root', () => {
    const storage = new MemoryStorage()
    storage.setItem(SAVE_STORAGE_KEY, '[]')

    expectLoadError(loadGame(storage), 'invalid-shape')
  })

  it('rejects a save version mismatch', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...envelope, version: 2 }))

    expectLoadError(loadGame(storage), 'version-mismatch')
  })

  it('rejects a state version mismatch even with a valid envelope', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...envelope,
        state: { ...envelope.state, version: 2 },
      }),
    )

    expectLoadError(loadGame(storage), 'version-mismatch')
  })

  it('rejects a state with missing fields', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        state: { version: 1 },
      }),
    )

    expectLoadError(loadGame(storage), 'invalid-shape')
  })

  it('rejects an out-of-range field instead of clamping it', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...envelope,
        state: { ...envelope.state, supply: 101 },
      }),
    )

    expectLoadError(loadGame(storage), 'invalid-shape')
  })

  it('rejects an invalid enum value', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...envelope,
        state: { ...envelope.state, phase: 'attribution-ish' },
      }),
    )

    expectLoadError(loadGame(storage), 'invalid-shape')
  })

  it('rejects a structurally inconsistent state', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...envelope,
        state: {
          ...envelope.state,
          zhaoCamp: { ...envelope.state.zhaoCamp, flag: 'full', captured: false },
        },
      }),
    )

    expectLoadError(loadGame(storage), 'invalid-shape')
  })

  it('rejects an invalid savedAt timestamp', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)
    const envelope = savedEnvelope(storage)
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...envelope, savedAt: 'not-a-date' }))

    expectLoadError(loadGame(storage), 'invalid-shape')
  })
})

describe('clearSave', () => {
  it('removes the save and makes a later load report no-save', () => {
    const storage = new MemoryStorage()
    expect(saveGame(createInitialState(), storage).ok).toBe(true)

    clearSave(storage)

    expect(storage.has(SAVE_STORAGE_KEY)).toBe(false)
    expectLoadError(loadGame(storage), 'no-save')
  })

  it('is a safe no-op without storage', () => {
    expect(() => clearSave()).not.toThrow()
  })
})
