// Rolador de fórmulas: 1d20+12, 4d8+6, 2d20kh1+9, d%, 3d6-1, 4d6kl3...
import type { Roll } from './types'

/** Inteiro de 1 a n, sem viés (rejeita a sobra do módulo). */
export function secureDie(n: number) {
  const max = Math.floor(0x100000000 / n) * n
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= max)
  return (buf[0] % n) + 1
}

const TERM = /^([+-]?)(?:(\d*)d(\d+|%)(?:(kh|kl|k)(\d+))?|(\d+))/

export function roll(formula: string, die: (n: number) => number = secureDie): Roll {
  const src = formula.replace(/\s+/g, '').toLowerCase()
  if (!src) throw new Error('Digite uma fórmula, como 1d20+5.')
  const bad = () => new Error(`Não entendi "${formula}". Use algo como 1d20+5 ou 2d20kh1+3.`)
  const terms: Roll['terms'] = []
  let i = 0
  while (i < src.length) {
    const m = TERM.exec(src.slice(i))
    if (!m || m[0] === '' || (i > 0 && !m[1])) throw bad()
    const sign = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      terms.push({ kind: 'num', sign, value: Number(m[6]) })
    } else {
      const count = m[2] ? Number(m[2]) : 1
      const sides = m[3] === '%' ? 100 : Number(m[3])
      if (count < 1 || count > 100 || sides < 2 || sides > 1000) throw new Error('Use de 1 a 100 dados, com 2 a 1000 lados.')
      const rolls = Array.from({ length: count }, () => die(sides))
      let kept = rolls.map(() => true)
      if (m[4]) {
        const k = Number(m[5])
        if (k < 1 || k > count) throw bad()
        const order = rolls.map((v, idx) => [v, idx]).sort((a, b) => (m[4] === 'kl' ? a[0] - b[0] : b[0] - a[0]))
        const keep = new Set(order.slice(0, k).map((p) => p[1]))
        kept = rolls.map((_, idx) => keep.has(idx))
      }
      terms.push({ kind: 'dice', sign, sides, rolls, kept })
    }
    i += m[0].length
  }
  let total = 0
  let nat: number | undefined
  for (const t of terms) {
    if (t.kind === 'num') total += t.sign * t.value
    else {
      const keptVals = t.rolls.filter((_, idx) => t.kept[idx])
      total += t.sign * keptVals.reduce((a, b) => a + b, 0)
      if (nat === undefined && t.sides === 20 && keptVals.length === 1) nat = keptVals[0]
    }
  }
  return { formula: src, total, nat, terms }
}

/** Texto parece uma fórmula de dados? (usado no campo único de chat/rolagem) */
export function isFormula(text: string) {
  if (!/d/i.test(text)) return false
  try {
    roll(text, () => 1)
    return true
  } catch {
    return false
  }
}
