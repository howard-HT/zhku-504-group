export interface GameSettings {
  motion: boolean
  /** Original v1 key for wind and river ambience. */
  music: boolean
  soundtrack: boolean
  volume: number
  effects: boolean
}

export const SETTINGS_KEY = 'beishui.settings.v1'

export function readSettings(): GameSettings {
  const defaults = { motion: true, music: false, effects: true, soundtrack: true, volume: 32 }
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? 'null')
    for (const key of ['motion', 'music', 'effects', 'soundtrack'] as const) {
      if (typeof saved?.[key] === 'boolean') defaults[key] = saved[key]
    }
    if (Number.isInteger(saved?.volume) && saved.volume >= 0 && saved.volume <= 100)
      defaults.volume = saved.volume
    if (saved?.soundtrack === undefined && saved?.music === false && saved?.effects === false)
      defaults.soundtrack = false
  } catch {
    // Settings are optional even if local storage is unavailable.
  }
  return defaults
}

export function saveSettings(settings: GameSettings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // In private mode the current session still honors the switches.
  }
}
