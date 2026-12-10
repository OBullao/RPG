// Atacar um alvo no mapa: distância, alcance da arma e o que está no caminho (regras de combate do Tormenta20).
import { cellOf, hexCenter } from './grid'
import type { Attack, Character, Grid, Id, TerrainKind, Token } from './types'

export type Aim = {
  m: number // distância até o alvo, em metros
  ranged: boolean
  reach?: number // alcance em metros (vazio: a ficha não diz)
  out: boolean // longe demais: não dá para atacar
  far: boolean // à distância, além do alcance e até o dobro: −5 no ataque
  total: boolean // parede no caminho inteiro (cobertura total): não dá para atacar
  cover: boolean // obstáculo ou criatura na linha: +5 na Defesa do alvo
  engaged: boolean // à distância contra alvo em corpo a corpo com alguém: −5 no ataque
  flank: boolean // corpo a corpo com um aliado do lado oposto do alvo: +2 no ataque
}

/** Caixa [x0, y0, x1, y1] de um quadrado de terreno ("coluna,linha"; na hexagonal, a caixa em volta do hexágono). */
export function cellBox(g: Grid, key: string): number[] {
  const [a, b] = key.split(',').map(Number)
  if (g.type === 'hex') {
    const [x, y] = hexCenter(g, a, b)
    return [x - g.size / 2, y - g.size / 2, x + g.size / 2, y + g.size / 2]
  }
  return [g.offsetX + a * g.size, g.offsetY + b * g.size, g.offsetX + (a + 1) * g.size, g.offsetY + (b + 1) * g.size]
}
const overlap = (p: number[], q: number[]) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]

/** Alcance escrito na ficha: "corpo a corpo", "alongada", "curto" (9 m), "médio" (30 m), "longo" (90 m) ou "12m". */
export function reachOf(a: Attack): { ranged: boolean; m?: number } {
  const r = (a.range ?? '').toLowerCase().normalize('NFC')
  const n = r.match(/(\d+(?:[.,]\d+)?)\s*m\b/)
  const num = n ? Number(n[1].replace(',', '.')) : undefined
  const named = /curt/.test(r) ? 9 : /m[ée]di/.test(r) ? 30 : /\blong/.test(r) ? 90 : undefined
  if (named !== undefined || (num ?? 0) > 3) return { ranged: true, m: num ?? named }
  if (a.skill === 'Pontaria') return { ranged: true, m: num }
  if (a.skill === 'Luta' || /corpo|alongad/.test(r) || num !== undefined) return { ranged: false, m: num ?? (/alongad/.test(r) ? 3 : 1.5) }
  return { ranged: false } // magia ou outra perícia sem alcance escrito: não confere
}

const span = (c: number, size: number, cell: number, off: number) => [Math.floor((c - (size * cell) / 2 - off) / cell + 0.01), Math.floor((c + (size * cell) / 2 - off) / cell - 0.01)]

/** Quadrados entre os espaços de dois tokens (vizinhos = 1). Diagonais alternam 1 e 2, como na régua. */
export function squaresBetween(g: Grid, a: Token, b: Token): number {
  if (g.type === 'hex') {
    const [q1, r1] = cellOf(g, a.x, a.y), [q2, r2] = cellOf(g, b.x, b.y)
    const d = (Math.abs(q2 - q1) + Math.abs(r2 - r1) + Math.abs(q2 + r2 - q1 - r1)) / 2
    return Math.max(0, d - Math.floor((a.size - 1) / 2) - Math.floor((b.size - 1) / 2))
  }
  const [ax0, ax1] = span(a.x, a.size, g.size, g.offsetX), [bx0, bx1] = span(b.x, b.size, g.size, g.offsetX)
  const [ay0, ay1] = span(a.y, a.size, g.size, g.offsetY), [by0, by1] = span(b.y, b.size, g.size, g.offsetY)
  const dx = Math.max(0, bx0 - ax1, ax0 - bx1), dy = Math.max(0, by0 - ay1, ay0 - by1)
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2)
}

const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
/** Segmentos se cruzam (encostar na ponta não conta). */
function crosses(p: number[], q: number[]) {
  const d1 = cross(q[0], q[1], q[2], q[3], p[0], p[1]), d2 = cross(q[0], q[1], q[2], q[3], p[2], p[3])
  const d3 = cross(p[0], p[1], p[2], p[3], q[0], q[1]), d4 = cross(p[0], p[1], p[2], p[3], q[2], q[3])
  return d1 * d2 < 0 && d3 * d4 < 0
}
/** Trecho [t0, t1] do segmento que fica dentro da caixa [x0, y0, x1, y1] (vazio: não passa por ela). */
function clip(p: number[], b: number[]): [number, number] | undefined {
  let t0 = 0, t1 = 1
  const dx = p[2] - p[0], dy = p[3] - p[1]
  for (const [q, r] of [[-dx, p[0] - b[0]], [dx, b[2] - p[0]], [-dy, p[1] - b[1]], [dy, b[3] - p[1]]]) {
    if (q === 0) {
      if (r < 0) return
      continue
    }
    const t = r / q
    if (q < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return
  }
  return [t0, t1]
}
const hitsBox = (p: number[], b: number[]) => !!clip(p, b)

/** Lados da caixa em que o ponto está (canto conta como os dois). */
function sides(x: number, y: number, b: number[]) {
  const e = 0.5
  return { l: Math.abs(x - b[0]) < e, r: Math.abs(x - b[2]) < e, t: Math.abs(y - b[1]) < e, b: Math.abs(y - b[3]) < e }
}
/** Flanquear: a linha entre os centros de quem ataca e do aliado entra por um lado do espaço do alvo e sai pelo lado oposto. */
function opposite(a: Token, ally: Token, target: number[]) {
  const l = [a.x, a.y, ally.x, ally.y]
  const c = clip(l, target)
  if (!c) return false
  const at = (t: number) => sides(l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t, target)
  const p = at(c[0]), q = at(c[1])
  return (p.t && q.b) || (p.b && q.t) || (p.l && q.r) || (p.r && q.l)
}
const box = (t: Token, cell: number, inset: number) => {
  const h = (t.size * cell) / 2 - inset * cell
  return [t.x - h, t.y - h, t.x + h, t.y + h]
}
const corners = (b: number[]) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]

/** Lado do token: jogadores (ficha com dono ou controlado por alguém) contra o resto. */
const isPlayerSide = (t: Token, chars: Record<Id, Character>) => t.controlledBy.length > 0 || !!(t.characterId && chars[t.characterId]?.owner)

/**
 * Atacar `to` a partir de `from`. Cobertura: o atacante escolhe o canto do seu espaço que dá a melhor linha; se alguma linha
 * desse canto até um canto do alvo passa por parede ou criatura, o alvo tem cobertura (+5 na Defesa). Sem nenhuma linha livre
 * de parede, é cobertura total. Paredes que o jogador não recebe ficam para o Mestre conferir.
 */
export function aimAt(
  o: { grid: Grid; walls: number[][]; tokens: Token[]; characters: Record<Id, Character>; terrain?: Record<string, TerrainKind>; noCover?: boolean; noFlank?: boolean },
  a: Attack,
  from: Token,
  to: Token,
): Aim {
  const g = o.grid
  const sq = squaresBetween(g, from, to)
  const m = sq * g.meters
  const { ranged, m: reach } = reachOf(a)
  const out = reach !== undefined && m > (ranged ? 2 * reach : reach) + 0.01
  const far = ranged && reach !== undefined && !out && m > reach + 0.01
  const segs: number[][] = []
  for (const w of o.walls) for (let i = 0; i + 3 < w.length; i += 2) segs.push(w.slice(i, i + 4))
  const others = o.tokens.filter((t) => t.id !== from.id && t.id !== to.id).map((t) => box(t, g.size, 0.15))
  // terreno de cobertura (caixote, muro baixo) no caminho, sem contar o que está embaixo de quem ataca ou do alvo
  const spaces = [box(from, g.size, 0.02), box(to, g.size, 0.02)]
  for (const [k, kind] of Object.entries(o.terrain ?? {})) {
    if (kind !== 'cobertura') continue
    const b = cellBox(g, k)
    if (!spaces.some((s) => overlap(s, b))) others.push([b[0] + 0.1 * g.size, b[1] + 0.1 * g.size, b[2] - 0.1 * g.size, b[3] - 0.1 * g.size])
  }
  const ends = corners(box(to, g.size, 0.1))
  let total = true, cover = true
  for (const [x, y] of corners(box(from, g.size, 0.1))) {
    const lines = ends.map(([tx, ty]) => [x, y, tx, ty])
    const walled = lines.map((l) => segs.some((s) => crosses(l, s)))
    if (!walled.every(Boolean)) total = false
    if (!lines.some((l, i) => walled[i] || others.some((b) => hitsBox(l, b)))) cover = false
  }
  if (total || o.noCover) cover = false
  const side = isPlayerSide(to, o.characters)
  const engaged = ranged && o.tokens.some((t) => t.id !== to.id && isPlayerSide(t, o.characters) !== side && squaresBetween(g, t, to) <= 1)
  const mine = isPlayerSide(from, o.characters)
  const flank = !o.noFlank && !ranged && reach !== undefined && !out && o.tokens.some(
    (t) => t.id !== from.id && t.id !== to.id && isPlayerSide(t, o.characters) === mine && squaresBetween(g, t, to) <= 1 && opposite(from, t, box(to, g.size, 0)),
  )
  return { m, ranged, reach, out, far, total, cover, engaged, flank }
}

const fmt = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`

/** Por que não dá para atacar (vazio: dá). */
export function aimProblem(x: Aim, target: string, attack: string): string | undefined {
  if (x.total) return `Tem parede entre você e ${target} (cobertura total): não dá para atacar.`
  if (x.out) return `${target} está a ${fmt(x.m)}; o alcance de ${attack} é ${fmt(x.reach!)}${x.ranged ? ` (até ${fmt(2 * x.reach!)} com −5)` : ''}.`
}

/** Ajustes do Tormenta20 para este ataque. */
export function aimMods(x: Aim) {
  const notes: string[] = []
  if (x.cover) notes.push('cobertura: +5 na Defesa')
  if (x.far) notes.push('além do alcance: −5')
  if (x.engaged) notes.push('alvo em corpo a corpo: −5')
  if (x.flank) notes.push('flanqueando: +2')
  return { atk: (x.far ? -5 : 0) + (x.engaged ? -5 : 0) + (x.flank ? 2 : 0), def: x.cover ? 5 : 0, notes }
}

/** Etiqueta da linha de mira. */
export const aimLabel = (x: Aim) =>
  [fmt(x.m), x.total ? 'parede no caminho' : x.out ? 'fora do alcance' : '', ...aimMods(x).notes, x.reach === undefined && x.ranged ? 'alcance não está na ficha' : ''].filter(Boolean).join(' · ')
