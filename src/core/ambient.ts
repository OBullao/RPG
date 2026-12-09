// Sons ambiente gerados no navegador (Web Audio): nada para baixar, nada para enviar pela rede.
// O Mestre só manda o volume de cada um; cada navegador gera o seu.
import type { Ambient } from './types'

export const AMBIENTS: { key: Ambient; name: string }[] = [
  { key: 'chuva', name: 'Chuva' },
  { key: 'vento', name: 'Vento' },
  { key: 'fogueira', name: 'Fogueira' },
  { key: 'caverna', name: 'Caverna' },
  { key: 'mar', name: 'Mar' },
]

let ctx: AudioContext | null = null
const running: Partial<Record<Ambient, { out: GainNode; stop: () => void }>> = {}

export function audioContext() {
  ctx ??= new AudioContext()
  return ctx
}

/** Navegadores só liberam som depois de um clique. Devolve true se já está liberado. */
export async function unlockAudio() {
  const c = audioContext()
  if (c.state !== 'running') await c.resume().catch(() => {})
  return c.state === 'running'
}

function noise(c: AudioContext, color: 'white' | 'pink' | 'brown', seconds = 6) {
  const len = c.sampleRate * seconds
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (color === 'white') d[i] = w
    else if (color === 'brown') {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else {
      // ruído rosa (aproximação de Paul Kellet)
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    }
  }
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true
  return src
}

function filter(c: AudioContext, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}

function lfo(c: AudioContext, rate: number, depth: number, target: AudioParam) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = rate
  g.gain.value = depth
  o.connect(g).connect(target)
  o.start()
  return o
}

/** Monta um som ambiente e devolve a saída e como parar. */
function build(c: AudioContext, kind: Ambient): { out: GainNode; stop: () => void } {
  const out = c.createGain()
  out.gain.value = 0
  out.connect(c.destination)
  const sources: AudioScheduledSourceNode[] = []
  const timers: number[] = []
  let alive = true
  const add = <T extends AudioScheduledSourceNode>(s: T) => (sources.push(s), s)

  if (kind === 'chuva') {
    const n = add(noise(c, 'white'))
    const g = c.createGain()
    g.gain.value = 0.35
    n.connect(filter(c, 'highpass', 900)).connect(filter(c, 'lowpass', 7000)).connect(g).connect(out)
    const body = add(noise(c, 'brown'))
    const g2 = c.createGain()
    g2.gain.value = 0.5
    body.connect(filter(c, 'lowpass', 450)).connect(g2).connect(out)
    n.start()
    body.start()
  } else if (kind === 'vento') {
    const n = add(noise(c, 'pink'))
    const bp = filter(c, 'bandpass', 500, 0.9)
    const g = c.createGain()
    g.gain.value = 0.9
    n.connect(bp).connect(g).connect(out)
    add(lfo(c, 0.07, 320, bp.frequency))
    add(lfo(c, 0.13, 0.35, g.gain))
    n.start()
  } else if (kind === 'mar') {
    const n = add(noise(c, 'brown'))
    const lp = filter(c, 'lowpass', 700)
    const g = c.createGain()
    g.gain.value = 0.55
    n.connect(lp).connect(g).connect(out)
    add(lfo(c, 0.08, 0.45, g.gain))
    add(lfo(c, 0.08, 300, lp.frequency))
    n.start()
  } else if (kind === 'fogueira') {
    const n = add(noise(c, 'brown'))
    const g = c.createGain()
    g.gain.value = 0.6
    n.connect(filter(c, 'lowpass', 500)).connect(g).connect(out)
    n.start()
    // estalos: rajadas curtas de ruído agudo em intervalos aleatórios
    const crackleBuf = noise(c, 'white', 1).buffer!
    const crackle = () => {
      if (!alive) return
      const s = c.createBufferSource()
      s.buffer = crackleBuf
      const e = c.createGain()
      const t = c.currentTime
      const len = 0.004 + Math.random() * 0.03
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(0.25 + Math.random() * 0.6, t + 0.002)
      e.gain.exponentialRampToValueAtTime(0.001, t + len)
      s.connect(filter(c, 'highpass', 1500 + Math.random() * 2500)).connect(e).connect(out)
      s.start(t, Math.random() * 0.9, len + 0.01)
      timers[0] = window.setTimeout(crackle, 40 + Math.random() * (Math.random() < 0.2 ? 600 : 180))
    }
    crackle()
  } else if (kind === 'caverna') {
    const n = add(noise(c, 'brown'))
    const g = c.createGain()
    g.gain.value = 0.5
    n.connect(filter(c, 'lowpass', 140)).connect(g).connect(out)
    n.start()
    // gotas com eco
    const delay = c.createDelay(1)
    delay.delayTime.value = 0.27
    const fb = c.createGain()
    fb.gain.value = 0.38
    delay.connect(fb).connect(delay)
    delay.connect(out)
    const drip = () => {
      if (!alive) return
      const o = c.createOscillator()
      const e = c.createGain()
      const t = c.currentTime
      const f = 900 + Math.random() * 900
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.07)
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(0.35, t + 0.005)
      e.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
      o.connect(e)
      e.connect(out)
      e.connect(delay)
      o.start(t)
      o.stop(t + 0.15)
      timers[0] = window.setTimeout(drip, 700 + Math.random() * 2600)
    }
    drip()
  }

  return {
    out,
    stop: () => {
      alive = false
      timers.forEach(clearTimeout)
      for (const s of sources)
        try {
          s.stop()
        } catch {
          /* já parou */
        }
      setTimeout(() => out.disconnect(), 100)
    },
  }
}

/** Aplica os volumes (0 a 1) de cada ambiente, com o volume geral deste navegador. */
export function setAmbients(levels: Partial<Record<Ambient, number>>, master: number) {
  const c = audioContext()
  for (const { key } of AMBIENTS) {
    const v = Math.max(0, Math.min(1, levels[key] ?? 0)) * master
    const cur = running[key]
    if (v > 0.001) {
      const node = cur ?? (running[key] = build(c, key))
      node.out.gain.setTargetAtTime(v * 0.6, c.currentTime, 0.4)
    } else if (cur) {
      cur.out.gain.setTargetAtTime(0, c.currentTime, 0.3)
      delete running[key]
      setTimeout(cur.stop, 1500)
    }
  }
}

export function stopAmbients() {
  for (const { key } of AMBIENTS) {
    running[key]?.stop()
    delete running[key]
  }
}
