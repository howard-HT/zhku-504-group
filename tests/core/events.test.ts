import { describe, expect, it } from 'vitest'
import {
  appendEvent,
  appendEvents,
  createEvent,
  ENGINE_REASON_KEYS,
} from '../../src/core/events'
import { createInitialState, updateState } from '../../src/core/state'

describe('event log', () => {
  it('records turn, phase, field, old/new value and reasonKey', () => {
    const state = createInitialState()

    const event = createEvent(state, 'supply', 60, 58, 'TEST_MAINTENANCE')

    expect(event).toEqual({
      turnIndex: 1,
      phase: 'brief',
      field: 'supply',
      oldValue: 60,
      newValue: 58,
      reasonKey: 'TEST_MAINTENANCE',
    })
  })

  it('appends immutably and keeps the previous log untouched', () => {
    const state = createInitialState()
    const event = createEvent(state, 'supply', 60, 58, ENGINE_REASON_KEYS.MAINTENANCE)

    const next = appendEvent(state, event)

    expect(next).not.toBe(state)
    expect(next.log).toEqual([event])
    expect(state.log).toHaveLength(0)
    expect(next.supply).toBe(state.supply)
  })

  it('appends several events in the incoming order', () => {
    const state = createInitialState()
    const first = createEvent(state, 'supply', 60, 58, 'TEST')
    const second = createEvent(state, 'morale', 55, 50, 'TEST')

    const next = appendEvents(state, [first, second])

    expect(next.log).toEqual([first, second])
    expect(state.log).toHaveLength(0)
  })

  it('rejects an empty reasonKey', () => {
    const state = createInitialState()

    expect(() => createEvent(state, 'supply', 60, 58, '')).toThrow(/reasonKey/)
    expect(() => createEvent(state, 'supply', 60, 58, '   ')).toThrow(/reasonKey/)
    expect(() => appendEvent(state, { ...createEvent(state, 'supply', 60, 58, 'X'), reasonKey: '' })).toThrow(
      /reasonKey/,
    )
  })

  it('emits exactly one event per changed field and none for a no-op', () => {
    const state = createInitialState()

    const changed = updateState(state, { supply: 50, morale: 60 }, 'TEST_BATCH')
    expect(changed.events).toHaveLength(2)
    expect(changed.state.log).toHaveLength(2)
    expect(changed.events.map((event) => event.field)).toEqual(['supply', 'morale'])
    expect(changed.events.map((event) => event.reasonKey)).toEqual([
      'TEST_BATCH',
      'TEST_BATCH',
    ])

    const unchanged = updateState(state, { supply: 60 }, 'TEST_BATCH')
    expect(unchanged.events).toHaveLength(0)
    expect(unchanged.state).toBe(state)
  })

  it('produces the same event sequence for identical input', () => {
    const first = updateState(createInitialState(), { supply: 50, morale: 60 }, 'TEST')
    const second = updateState(createInitialState(), { supply: 50, morale: 60 }, 'TEST')

    expect(first.events).toEqual(second.events)
    expect(first.state).toEqual(second.state)
  })
})
