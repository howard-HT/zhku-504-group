import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGameAudio } from '../../src/ui/useGameAudio'

const enabled = { soundtrack: false, volume: 32, music: true, effects: true, motion: true }

class MockSource {
  buffer?: Float32Array
  loop = false
  connect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
}

function mockAudio() {
  const sources: MockSource[] = []
  const close = vi.fn(async () => {})
  const suspend = vi.fn(async () => {})
  const createBuffer = vi.fn((_channels: number, length: number) => {
    const data = new Float32Array(length)
    return Object.assign(data, { getChannelData: () => data })
  })
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 8000
      close = close
      suspend = suspend
      createBuffer = createBuffer
      createBufferSource() {
        const source = new MockSource()
        sources.push(source)
        return source
      }
    },
  )
  return { sources, close, suspend, createBuffer }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('game audio', () => {
  it('starts one ambience loop on a gesture and caches all four distinct cues', () => {
    const { sources, close, createBuffer } = mockAudio()
    const { result, unmount } = renderHook(() => useGameAudio(enabled))
    result.current('click')
    expect(sources).toHaveLength(0)
    fireEvent.pointerDown(window)
    fireEvent.keyDown(window, { key: '1' })
    expect(sources).toHaveLength(1)
    expect(sources[0].loop).toBe(true)
    for (const cue of ['click', 'order', 'page', 'event', 'click'] as const) result.current(cue)
    expect(sources).toHaveLength(6)
    expect(createBuffer).toHaveBeenCalledTimes(5)
    for (const source of sources) {
      expect(source.start).toHaveBeenCalledOnce()
      expect(source.buffer?.some((x) => Math.abs(x) > 0.001)).toBe(true)
      expect(source.buffer?.every((x) => Math.abs(x) < 1)).toBe(true)
    }
    unmount()
    expect(close).toHaveBeenCalledOnce()
    fireEvent.pointerDown(window)
    expect(sources).toHaveLength(6)
  })

  it('mutes channels independently and restarts only ambience when visible again', () => {
    const { sources, suspend } = mockAudio()
    const { result, rerender } = renderHook(useGameAudio, { initialProps: enabled })
    fireEvent.keyDown(window, { key: 'Enter' })
    result.current('event')
    rerender({ ...enabled, effects: false })
    expect(sources[1].stop).toHaveBeenCalledOnce()
    expect(sources[0].stop).not.toHaveBeenCalled()
    result.current('click')
    expect(sources).toHaveLength(2)
    rerender({ ...enabled, music: false })
    expect(sources[0].stop).toHaveBeenCalledOnce()
    result.current('click')
    expect(sources).toHaveLength(3)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(suspend).toHaveBeenCalledOnce()
    expect(sources[2].stop).toHaveBeenCalledOnce()
    rerender(enabled)
    result.current('page')
    expect(sources).toHaveLength(3)
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(sources).toHaveLength(4)
    expect(sources[3].loop).toBe(true)
  })

  it('allows the game to continue when no device is available', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('unavailable')
        }
      },
    )
    const { result } = renderHook(() => useGameAudio(enabled))
    fireEvent.pointerDown(window)
    expect(() => result.current('order')).not.toThrow()
  })
})
