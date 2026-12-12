// 《井陉暮云》 — 24 bars in D minor pentatonic, 72 bpm.
// Rebuild with node scripts/compose.mjs. Everything, including the room, is synthesized.
import { writeFileSync } from 'node:fs'
const rate = 24000
const beat = 60 / 72
const size = rate * 80
const left = new Float32Array(size)
const right = new Float32Array(size)
const tau = 2 * Math.PI
let seed = 831
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296 - 0.5
}

// Each pair is a half-beat offset and a MIDI note. Airy pauses separate the phrases.
const melody = [
  [1, 69, 4, 72, 6, 74],
  [0, 77, 3, 74, 5, 72],
  [0, 69, 4, 67, 6, 65],
  [0, 62, 6, 57],
  [0, 65, 2, 67, 4, 69, 7, 72],
  [0, 74, 5, 72, 6, 69],
  [0, 67, 3, 65, 4, 67, 6, 60],
  [0, 62],
  [0, 74, 3, 77, 4, 79, 6, 81],
  [0, 79, 3, 77, 4, 74],
  [0, 72, 2, 74, 5, 69, 7, 67],
  [0, 65, 4, 69, 6, 72],
  [0, 74, 3, 69, 4, 72, 6, 74],
  [0, 77, 2, 79, 4, 81, 7, 79],
  [0, 77, 2, 74, 4, 72, 6, 69],
  [0, 67, 3, 69, 5, 62],
  [1, 69, 4, 72, 6, 74],
  [0, 77, 4, 79, 6, 77],
  [0, 74, 3, 72, 4, 69],
  [0, 67, 4, 65, 6, 60],
  [0, 62, 2, 65, 4, 67, 6, 69],
  [0, 72, 4, 69, 6, 67],
  [0, 65, 3, 62, 5, 60],
  [0, 62],
]
const roots = [
  38, 41, 36, 38, 41, 38, 36, 38, 38, 41, 36, 41, 38, 41, 36, 38, 38, 41, 45, 36, 38, 36, 34, 38,
]
function voice(kind, start, midi, beats, level, pan) {
  const hz = 440 * 2 ** ((midi - 69) / 12)
  const length = Math.round(beats * beat * rate)
  const offset = Math.round(start * beat * rate)
  const a = level * Math.sqrt((1 - pan) / 2)
  const b = level * Math.sqrt((1 + pan) / 2)
  let air = 0
  for (let i = 0; i < length; i++) {
    const t = i / rate
    const x = tau * hz * t
    const end = (length - i) / rate
    air += (random() - air) * 0.31
    let v
    if (kind === 'silk') {
      const p = x + 0.22 * (1 - Math.exp(-32 * t))
      v =
        Math.min(1, t * 240, end * 6) *
        (Math.exp(-1.65 * t) * (Math.sin(p) + 0.25 * Math.sin(p * 1.003)) +
          Math.exp(-3.1 * t) * (0.45 * Math.sin(p * 2.002) + 0.3 * Math.sin(p * 3.009)) +
          Math.exp(-7 * t) * (0.22 * Math.sin(p * 4.018) + 0.17 * Math.sin(p * 5.03)) +
          0.6 * air * Math.exp(-64 * t))
    } else if (kind === 'bamboo') {
      const p = x + 0.34 * Math.sin(tau * 4.8 * t) * Math.min(1, t * 2) + 1.6 * Math.exp(-35 * t)
      v =
        Math.min(1, t * 9, end * 5) *
        (0.94 + 0.06 * Math.sin(tau * 4.8 * t)) *
        (Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.085 * Math.sin(3 * p) + 0.23 * air)
    } else if (kind === 'drum') {
      const p = x + 10 * (1 - Math.exp(-27 * t))
      v =
        Math.min(1, t * 300, end * 8) *
        (Math.exp(-5 * t) * (Math.sin(p) + 0.35 * Math.sin(1.51 * p)) + air * Math.exp(-55 * t))
    } else {
      v =
        Math.min(1, t * 1.3, end * 1.4) *
        (Math.sin(x) + 0.55 * Math.sin(1.501 * x) + 0.36 * Math.sin(2.004 * x))
    }
    const index = (offset + i) % size
    left[index] += a * v
    right[index] += b * v
  }
}
melody.forEach((notes, bar) => {
  const start = bar * 4
  const root = roots[bar]
  const middle = bar >= 8 && bar < 16
  voice('bow', start, root, 4.9, 0.07, 0)
  const fifth = root + 7
  ;[root, fifth, root + 12, fifth + 12, root + 12, fifth].forEach((n, i) => {
    if (bar === 23 && i > 1) return
    voice(
      'silk',
      start + [0, 0.51, 1.5, 2, 2.75, 3.5][i] + random() * 0.018 + 0.012,
      n,
      3,
      i === 0 ? 0.18 : 0.074 + random() * 0.021,
      -0.42,
    )
  })
  for (let i = 0; i < notes.length; i += 2) {
    const at = start + notes[i] / 2
    const n = notes[i + 1]
    const length = ((notes[i + 2] ?? 8) - notes[i]) / 2
    const flute = bar >= 4 && bar < 20
    voice('silk', at, n, 3.25, flute ? 0.095 : 0.17, 0.22)
    if (flute) voice('bamboo', at + 0.027, n - 12, length * 0.95, 0.107, 0.32)
    if (length >= 1.5 && bar !== 23) voice('silk', at + 0.77, n + 12, 2, 0.038, -0.58)
  }
  if (middle || (bar >= 4 && bar < 20 && bar % 2 === 0)) {
    voice('drum', start, 34, 1.6, 0.19, 0)
    if (middle) {
      voice('drum', start + 2.5, 41, 1, 0.12, 0.16)
      if (bar % 2) voice('drum', start + 3.5, 38, 1, 0.085, -0.16)
    }
  }
})
// Circular reflections keep reverberation continuous across the loop point.
for (const channel of [left, right]) {
  const dry = channel.slice()
  for (let tap = 0; tap < 42; tap++) {
    const delay = Math.floor(rate * (0.037 + tap * 0.038 + random() * 0.028))
    const gain = 0.096 * Math.exp(-tap * 0.078) * (random() > 0 ? 1 : -1)
    for (let i = 0; i < size; i++) channel[i] += gain * dry[(i + size - delay) % size]
  }
}
const out = Buffer.alloc(44 + size * 4)
out.write('RIFF')
out.writeUInt32LE(out.length - 8, 4)
out.write('WAVEfmt ', 8)
out.writeUInt32LE(16, 16)
out.writeUInt16LE(1, 20)
out.writeUInt16LE(2, 22)
out.writeUInt32LE(rate, 24)
out.writeUInt32LE(rate * 4, 28)
out.writeUInt16LE(4, 32)
out.writeUInt16LE(16, 34)
out.write('data', 36)
out.writeUInt32LE(size * 4, 40)
for (let i = 0; i < size; i++) {
  out.writeInt16LE(Math.round(29000 * Math.tanh(left[i] * 1.55)), 44 + i * 4)
  out.writeInt16LE(Math.round(29000 * Math.tanh(right[i] * 1.55)), 46 + i * 4)
}
writeFileSync(new URL('../src/audio/jingxing.wav', import.meta.url), out)
