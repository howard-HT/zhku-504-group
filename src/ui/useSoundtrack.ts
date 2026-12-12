/// <reference types="vite/client" />
import { useEffect, useRef } from 'react'
import theme from '../audio/jingxing.wav?url'

// Keep one transport through menu, play, and review. Pausing preserves the phrase.
export function useSoundtrack(enabled: boolean, volume: number) {
  const track = useRef<HTMLAudioElement>()
  const unlocked = useRef(false)

  useEffect(
    () => () => {
      track.current?.pause()
      track.current = undefined
    },
    [],
  )

  useEffect(() => {
    const sync = () => {
      if (!enabled || document.hidden || !unlocked.current) {
        if (track.current && !track.current.paused) track.current.pause()
        return
      }
      try {
        const audio = (track.current ??= new Audio(theme))
        audio.loop = true
        audio.volume = volume / 100
        // Another gesture can retry if the host declined playback.
        if (audio.paused) void audio.play().catch(() => {})
      } catch {
        // The board remains playable on machines without media support.
      }
    }
    const unlock = () => {
      unlocked.current = true
      sync()
    }
    sync()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [enabled, volume])
}
