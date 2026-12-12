import { useCallback, useEffect, useRef } from 'react'
import type { GameSettings } from './gameSettings'

type Cue = 'click' | 'order' | 'page' | 'event'
type Clip = Cue | 'river'
const durations = { click: 0.11, order: 0.23, page: 0.33, event: 0.9, river: 8 }
const tau = 2 * Math.PI

/** Render each short sound once. No network, files or continuously running JS timers. */
function synthesize(ctx: AudioContext, clip: Clip): AudioBuffer {
  const duration = durations[clip]
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  let wind = 0
  let water = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx.sampleRate
    const noise = Math.random() * 2 - 1
    const attack = Math.min(1, t * 600)
    const fade = Math.min(1, (duration - t) * 100)
    switch (clip) {
      case 'river': {
        // Two low-pass noise bands with different swells. Taper both loop edges.
        wind += 0.026 * (noise - wind)
        water += 0.22 * (noise - water)
        const swell = Math.sin((tau * t) / duration)
        samples[i] =
          Math.min(1, t * 25, fade) *
          (wind * (0.1 + 0.035 * swell) + (water - wind) * (0.026 + 0.008 * Math.sin(3 * t)))
        break
      }
      case 'click':
        samples[i] =
          attack *
          fade *
          Math.exp(-55 * t) *
          (0.11 * Math.sin(tau * 960 * t) + 0.045 * Math.sin(tau * 1440 * t) + 0.05 * noise)
        break
      case 'page':
        water += 0.28 * (noise - water)
        samples[i] =
          water * 0.14 * Math.sin((Math.PI * t) / duration) ** 2 * (0.7 + 0.3 * Math.cos(50 * t))
        break
      case 'order':
      case 'event': {
        const drum = clip === 'event'
        // A short pitch drop gives the drum and seal a distinct impact.
        const phase = tau * ((drum ? 84 : 155) * t + 1.35 * (1 - Math.exp(-55 * t)))
        samples[i] =
          attack *
          fade *
          (0.26 * Math.sin(phase) * Math.exp(-(drum ? 6 : 24) * t) +
            0.14 * noise * Math.exp(-85 * t))
        break
      }
    }
  }
  return buffer
}

class GameAudio {
  private ctx?: AudioContext
  private buffers = new Map<Clip, AudioBuffer>()
  private active = new Map<AudioBufferSourceNode, Clip>()
  private unlocked = false

  sync(music: boolean, effects: boolean, gesture = false) {
    this.unlocked ||= gesture
    const audible = this.unlocked && !document.hidden
    let riverPlaying = false
    for (const [source, clip] of this.active) {
      if (!audible || !(clip === 'river' ? music : effects)) {
        source.stop()
        this.active.delete(source)
      } else if (clip === 'river') {
        riverPlaying = true
      }
    }
    if (!audible || (!music && !effects)) {
      void this.ctx?.suspend().catch(() => {})
      return
    }
    if (!window.AudioContext) return
    try {
      this.ctx ??= new AudioContext()
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      if (music && !riverPlaying) this.play('river')
    } catch {
      // An unavailable audio device must not interrupt a game.
    }
  }

  play(clip: Clip) {
    const ctx = this.ctx
    if (!ctx || document.hidden) return
    try {
      const buffer = this.buffers.get(clip) ?? synthesize(ctx, clip)
      this.buffers.set(clip, buffer)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = clip === 'river'
      source.connect(ctx.destination)
      source.onended = () => {
        this.active.delete(source)
        source.disconnect()
      }
      source.start()
      this.active.set(source, clip)
    } catch {
      // Silently skip the cue if playback is unavailable.
    }
  }

  dispose() {
    this.active.clear()
    this.buffers.clear()
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
  }
}

export function useGameAudio({ music, effects }: GameSettings): (cue: Cue) => void {
  const player = useRef<GameAudio | null>(null)
  useEffect(() => {
    const audio = new GameAudio()
    player.current = audio
    return () => {
      player.current = null
      audio.dispose()
    }
  }, [])

  useEffect(() => {
    const sync = () => player.current?.sync(music, effects)
    const unlock = () => player.current?.sync(music, effects, true)
    sync()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [music, effects])

  return useCallback(
    (cue: Cue) => {
      if (effects) player.current?.play(cue)
    },
    [effects],
  )
}
