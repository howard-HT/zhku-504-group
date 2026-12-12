import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isAllowedNavigation } from '../../electron/navigation'
import { evaluateActionAvailability, isActionAvailable } from '../../src/core/actions'
import { resolveCamp } from '../../src/core/camp'
import {
  clearAutoSave,
  clearSave,
  hasSavedGame,
  loadAutoGame,
  loadGame,
  saveAutoGame,
  saveGame,
  type KeyValueStorage,
} from '../../src/core/persist'
import { applyAction } from '../../src/core/reducer'
import { beginTurn, createInitialState } from '../../src/core/state'
import { ACTION_IDS, type ActionId, type GameState } from '../../src/core/types'
import { UNAVAILABLE_REASON_LABEL } from '../../src/ui/availability'

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

describe('V1: Core improvements & single source of truth', () => {
  it('V1-03: A2-BRIBE camp intel tag reduces R9 cavalry loss by 1 when depth < 2', () => {
    const base = createInitialState()
    const common: GameState = {
      ...base,
      turnIndex: 9,
      phase: 'decision',
      hanMain: { ...base.hanMain, zone: 'bank', lineHeld: true, engaged: true },
      hanCavalry: { ...base.hanCavalry, committed: true, strength: 3, status: 'intact' },
      zhaoMain: { ...base.zhaoMain, zone: 'bank', engaged: true, depth: 1 },
      zhaoCamp: { ...base.zhaoCamp, guard: 2, captured: false },
    }

    const withoutTag = resolveCamp({ ...common, intelTags: [] }, 'flagtower')
    const withCampTag = resolveCamp({ ...common, intelTags: ['camp'] }, 'flagtower')

    expect(withoutTag.state.hanCavalry.strength).toBe(1) // guard 2 -> -2
    expect(withCampTag.state.hanCavalry.strength).toBe(2) // guard 2 - 1 camp discount -> -1
    expect(withCampTag.events.some((e) => e.reasonKey === 'INTEL_CAMP_DISCOUNT')).toBe(true)
  })

  it('V1-05: evaluateActionAvailability matches isActionAvailable and maps every reason', () => {
    const paths: readonly (readonly ActionId[])[] = [
      ['A1-SCOUT', 'A2-INTERCEPT', 'A3-RUSH', 'A4-BACKWATER', 'A5-WEAKNESS', 'A6-WAIT'],
      ['A1-FEINT', 'A2-NOSCOUT', 'A3-STEADY', 'A4-TERRAIN', 'A5-PROVOKE', 'A6-WAIT', 'S-BURN'],
    ]

    for (const seq of paths) {
      let state = beginTurn(createInitialState()).state
      for (const actionId of seq) {
        for (const id of ACTION_IDS) {
          const result = evaluateActionAvailability(state, id)
          expect(result.available).toBe(isActionAvailable(state, id))
          if (!result.available) {
            expect(UNAVAILABLE_REASON_LABEL[result.reason]).toBeTruthy()
          }
        }
        state = beginTurn(applyAction(state, { id: actionId, turnIndex: state.turnIndex }).state).state
      }
    }
  })

  it('V1-07: autosave and manual save slots are isolated and validated independently', () => {
    const storage = memoryStorage()
    const s1 = beginTurn(createInitialState()).state
    const s2 = beginTurn(applyAction(s1, { id: 'A1-SCOUT', turnIndex: 1 }).state).state

    expect(hasSavedGame(storage)).toBe(false)
    expect(saveGame(s1, storage).ok).toBe(true)
    expect(hasSavedGame(storage)).toBe(true)
    expect(saveAutoGame(s2, storage).ok).toBe(true)

    const manual = loadGame(storage)
    const auto = loadAutoGame(storage)
    expect(manual.ok && manual.state.turnIndex).toBe(1)
    expect(auto.ok && auto.state.turnIndex).toBe(2)

    clearAutoSave(storage)
    expect(loadAutoGame(storage).ok).toBe(false)
    expect(loadGame(storage).ok).toBe(true)

    clearSave(storage)
    expect(hasSavedGame(storage)).toBe(false)
  })

  it('V5-01: Electron navigation allowlist rejects arbitrary /dist/ files and external origins', () => {
    const entryFilePath = path.resolve('/app/resources/app.asar/dist/index.html')
    const prodPolicy = {
      isPackaged: true,
      devServerOrigin: 'http://localhost:5173',
      entryFilePath,
    }

    expect(isAllowedNavigation(pathToFileURL(entryFilePath).href, prodPolicy)).toBe(true)
    expect(isAllowedNavigation(`${pathToFileURL(entryFilePath).href}#debrief`, prodPolicy)).toBe(
      true,
    )
    expect(isAllowedNavigation('file:///tmp/dist/evil.html', prodPolicy)).toBe(false)
    expect(isAllowedNavigation('https://example.com', prodPolicy)).toBe(false)

    const devPolicy = { ...prodPolicy, isPackaged: false }
    expect(isAllowedNavigation('http://localhost:5173/', devPolicy)).toBe(true)
    expect(isAllowedNavigation('http://localhost:5174/', devPolicy)).toBe(false)
  })
})
