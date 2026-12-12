import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readSettings, saveSettings, SETTINGS_KEY } from '../../src/ui/gameSettings'
import { useSoundtrack } from '../../src/ui/useSoundtrack'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.removeItem(SETTINGS_KEY)
})

describe('original soundtrack', () => {
  it('starts on interaction, adjusts one loop in place and respects background and mute', () => {
    const media = {
      paused: true,
      loop: false,
      volume: 1,
      play: vi.fn(async () => {
        media.paused = false
      }),
      pause: vi.fn(() => {
        media.paused = true
      }),
    }
    const create = vi.fn(function () {
      return media
    })
    vi.stubGlobal('Audio', create)
    const { rerender, unmount } = renderHook(
      ({ enabled, volume }) => useSoundtrack(enabled, volume),
      { initialProps: { enabled: true, volume: 32 } },
    )
    expect(create).not.toHaveBeenCalled()
    fireEvent.pointerDown(window)
    fireEvent.keyDown(window, { key: '2' })
    expect(create).toHaveBeenCalledWith(expect.stringContaining('jingxing'))
    expect(media.loop).toBe(true)
    expect(media.play).toHaveBeenCalledOnce()
    rerender({ enabled: true, volume: 51 })
    expect(media.volume).toBe(0.51)
    expect(media.play).toHaveBeenCalledOnce()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(media.paused).toBe(true)
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(media.play).toHaveBeenCalledTimes(2)
    rerender({ enabled: false, volume: 51 })
    fireEvent.pointerDown(window)
    expect(media.paused).toBe(true)
    rerender({ enabled: true, volume: 51 })
    expect(create).toHaveBeenCalledOnce()
    expect(media.paused).toBe(false)
    unmount()
    expect(media.paused).toBe(true)
  })

  it('validates volume and preserves users who previously disabled both audio channels', () => {
    window.localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ music: false, effects: false, volume: 200 }),
    )
    expect(readSettings()).toMatchObject({ soundtrack: false, volume: 32 })
    const settings = { ...readSettings(), volume: 15, soundtrack: true }
    saveSettings(settings)
    expect(readSettings()).toEqual(settings)
  })
})
