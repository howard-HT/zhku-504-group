import { describe, expect, it } from 'vitest'
import { applyAction, legalActions } from '../../src/core/reducer'
import { beginTurn, createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'

/**
 * Bounded exhaustive reachability check over legal actions from a fresh game.
 *
 * It proves the three T12 completion properties that no single scripted vector
 * can: every reachable decision state offers at least one action, a settlement
 * never violates a state invariant, and all three battle outcomes are
 * reachable. The walk is deterministic and needs no randomness.
 */
describe('bounded reachability', () => {
  it('has no dead ends, no invariant throws and all three outcomes', () => {
    const stack: GameState[] = [createInitialState()]
    let visited = 0
    const finals = new Set<string>()

    while (stack.length > 0 && visited < 40000) {
      const state = stack.pop()!
      visited += 1

      if (state.turnIndex === 12) {
        finals.add(`${state.battleOutcome}/${state.failureLocked}`)
        continue
      }

      const started = beginTurn(state).state
      const legal = legalActions(started)
      expect(legal.length, `dead end at R${started.turnIndex}`).toBeGreaterThan(0)
      expect(legal.length).toBeLessThanOrEqual(3)

      // Reverse so the table's first action is explored first.
      for (const id of [...legal].reverse()) {
        stack.push(applyAction(started, { id, turnIndex: started.turnIndex }).state)
      }
    }

    expect(visited).toBeGreaterThan(1000)
    expect(finals.has('historical/null')).toBe(true)
    expect(finals.has('pyrrhic/null')).toBe(true)
    expect(finals.has('defeat/camp')).toBe(true)
    expect(finals.has('defeat/cavalry')).toBe(true)
    expect(finals.has('defeat/rout')).toBe(true)
  })
})
