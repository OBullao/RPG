// Cone de visão: o que um token enxerga agora, cortado pelas paredes que o Mestre desenhou.
import { inPoly } from './fog'
import type { Campaign, Character, Door, Explored, Grid, Id, Token } from './types'

export const DEFAULT_VISION = { angle: 120, range: 18 } // graus, metros
export const DEFAULT_FACING = -90 // para cima
export const DEFAULT_TORCH = 9 // metros que a tocha ilumina
export const DARK_LEFT = 0.2 // mapa escuro: sem visão no escuro, sobra 20% do alcance
const RAD = Math.PI / 180
const TAU = Math.PI * 2

/** Distância do ponto até o segmento (para ignorar paredes fora do alcance). */
function segDist(x: number, y: number, w: number[]) {
  const [ax, ay, bx, by] = w
  const dx = bx - ax, dy = by - ay
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0
  return Math.hypot(ax + t * dx - x, ay + t * dy - y)
}

/** Até onde vai o raio saindo de (x, y) na direção (dx, dy) antes de bater numa parede. */
function cast(x: number, y: number, dx: number, dy: number, range: number, walls: number[][]) {
  let best = range
  for (const [x1, y1, x2, y2] of walls) {
    const sx = x2 - x1, sy = y2 - y1
    const den = dx * sy - dy * sx
    if (Math.abs(den) < 1e-9) continue
    const t = ((x1 - x) * sy - (y1 - y) * sx) / den // ao longo do raio
    const u = ((x1 - x) * dy - (y1 - y) * dx) / den // ao longo da parede
    if (t > 1e-6 && t < best && u >= -1e-9 && u <= 1 + 1e-9) best = t
  }
  return best
}

const cache = new WeakMap<number[][], Map<string, number[]>>()

/**
 * Polígono da visão: [x, y, ...]. Cone começa no próprio token; de 360° em diante vira um contorno fechado.
 * Raios vão para as pontas das paredes (para recortar certinho) e a cada 3° (para o arco do alcance).
 */
export function visionPolygon(x: number, y: number, facing: number, fov: number, range: number, walls: number[][]): number[] {
  const key = `${x}|${y}|${facing}|${fov}|${range}`
  let memo = cache.get(walls)
  if (!memo) cache.set(walls, (memo = new Map()))
  const hit = memo.get(key)
  if (hit) return hit
  const full = fov >= 359
  const start = full ? 0 : (facing - fov / 2) * RAD
  const span = full ? TAU : Math.max(1, fov) * RAD
  const near = walls.filter((w) => segDist(x, y, w) <= range)
  const angles: number[] = []
  const steps = Math.ceil(span / (3 * RAD))
  for (let i = 0; i <= steps; i++) angles.push((span * i) / steps)
  for (const [x1, y1, x2, y2] of near)
    for (const [ex, ey] of [[x1, y1], [x2, y2]]) {
      if (Math.hypot(ex - x, ey - y) > range * 1.01) continue
      const a = Math.atan2(ey - y, ex - x)
      for (const d of [-1e-4, 0, 1e-4]) {
        const rel = (((a + d - start) % TAU) + TAU) % TAU
        if (rel <= span) angles.push(rel)
      }
    }
  angles.sort((a, b) => a - b)
  const pts = full ? [] : [x, y]
  for (const rel of angles) {
    const a = start + rel
    const d = cast(x, y, Math.cos(a), Math.sin(a), range, near)
    pts.push(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d))
  }
  if (memo.size > 500) memo.clear()
  memo.set(key, pts)
  return pts
}

type VisionCtx = Pick<Campaign, 'scene' | 'walls' | 'characters'> & { doors?: Door[] }

/** O que bloqueia a visão: paredes e portas fechadas (mesma lista enquanto nada muda, para aproveitar o cálculo guardado). */
const blockMemo = new WeakMap<number[][], { doors?: Door[]; out: number[][] }>()
export function blockers(c: { walls: number[][]; doors?: Door[] }): number[][] {
  if (!c.doors?.length) return c.walls
  const m = blockMemo.get(c.walls)
  if (m && m.doors === c.doors) return m.out
  const out = [...c.walls, ...c.doors.filter((d) => !d.open).map((d) => d.p)]
  blockMemo.set(c.walls, { doors: c.doors, out })
  return out
}

const baseRange = (c: Pick<VisionCtx, 'characters'>, t: Token) => {
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  return { m: (ch ? ch.visionRange : t.vision?.range) ?? DEFAULT_VISION.range, dark: !!(ch ? ch.darkvision : t.darkvision) }
}

/** Metros que a tocha do token ilumina (0 = sem tocha). Token ligado a uma ficha usa a da ficha. */
export function torchOf(c: Pick<VisionCtx, 'characters'>, t: Token): number {
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  const src = ch ?? t
  return src.torch ? Math.max(0, src.torchRange ?? DEFAULT_TORCH) : 0
}

/**
 * Alcance efetivo em metros. Token ligado a uma ficha usa o alcance e a visão no escuro da ficha;
 * sem ficha, os do próprio token. Em mapa escuro, quem não tem visão no escuro fica com 20%;
 * segurando tocha, enxerga até onde ela ilumina (sem passar do alcance normal).
 */
export function visionRange(c: Omit<VisionCtx, 'walls'>, t: Token): number {
  const b = baseRange(c, t)
  if (!c.scene.dark || b.dark) return b.m
  return Math.max(b.m * DARK_LEFT, Math.min(b.m, torchOf(c, t)))
}

/** Polígono do que o token enxerga agora no mapa (cone cortado pelas paredes). */
export function tokenVision(c: VisionCtx, t: Token): number[] {
  const g = c.scene.grid
  return visionPolygon(t.x, t.y, t.facing ?? DEFAULT_FACING, (t.vision ?? DEFAULT_VISION).angle, (visionRange(c, t) / g.meters) * g.size, blockers(c))
}

export const pointSeen = (polys: number[][], x: number, y: number) => polys.some((p) => p.length >= 6 && inPoly(p, x, y))

/** Algum dos polígonos alcança o token (centro ou beiradas)? */
export function seenBy(polys: number[][], t: Token, g: Grid) {
  const r = (t.size * g.size) / 2 * 0.7
  return [[t.x, t.y], [t.x + r, t.y], [t.x - r, t.y], [t.x, t.y + r], [t.x, t.y - r]].some(([px, py]) => pointSeen(polys, px, py))
}

/** Raio da percepção imediata: o próprio token mais 0,5 quadrado em volta. */
export const perceptionRadius = (t: Token, g: Grid) => (t.size * g.size) / 2 + g.size / 2

/** Tudo o que o token enxerga agora: o cone mais a percepção em volta, ambos cortados pelas paredes. */
export function sightOf(c: VisionCtx, t: Token): number[][] {
  return [tokenVision(c, t), visionPolygon(t.x, t.y, 0, 360, perceptionRadius(t, c.scene.grid), blockers(c))]
}

/** Lado da célula da memória de exploração: meio quadrado. */
export const exploreCell = (g: Grid) => g.size / 2
export const cellKey = (x: number, y: number, cell: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`

/** Células cujo centro cai dentro de algum polígono. */
export function cellsOf(polys: number[][], cell: number): string[] {
  const out: string[] = []
  for (const p of polys) {
    if (p.length < 6) continue
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]), x1 = Math.max(x1, p[i])
      y0 = Math.min(y0, p[i + 1]), y1 = Math.max(y1, p[i + 1])
    }
    for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx++)
      for (let cy = Math.floor(y0 / cell); cy <= Math.floor(y1 / cell); cy++)
        if (inPoly(p, (cx + 0.5) * cell, (cy + 0.5) * cell)) out.push(`${cx},${cy}`)
  }
  return out
}

/** Jogadores que controlam o token (e portanto enxergam por ele). */
export const controllers = (t: Token, chars: Record<Id, Character>): Id[] =>
  [...t.controlledBy, t.characterId ? chars[t.characterId]?.owner : undefined].filter((x): x is Id => !!x)

/** Memória do próprio token (vale também para NPC e inimigo), usada em "Ver pelos olhos dele". */
export const tokenMemory = (id: Id) => 't:' + id

/**
 * Caminho entre duas posições do token, de meio em meio quadrado e de 15 em 15 graus, para o explorado
 * não ficar com buracos quando ele anda ou gira rápido. Salto grande (mais de 6 quadrados) é teletransporte: só as pontas.
 */
export function pathBetween(a: Token, b: Token, g: Grid): Token[] {
  const dist = Math.hypot(b.x - a.x, b.y - a.y)
  const fa = a.facing ?? DEFAULT_FACING
  const turn = ((((b.facing ?? DEFAULT_FACING) - fa) % 360) + 540) % 360 - 180 // menor giro
  if (dist > 6 * g.size) return [a, b]
  const n = Math.max(1, Math.ceil(dist / (g.size / 2)), Math.ceil(Math.abs(turn) / 15))
  if (n === 1) return [a, b]
  return Array.from({ length: n + 1 }, (_, i) =>
    i === n ? b : { ...b, x: Math.round(a.x + ((b.x - a.x) * i) / n), y: Math.round(a.y + ((b.y - a.y) * i) / n), facing: fa + (turn * i) / n },
  )
}

/**
 * Soma ao explorado o que esses tokens enxergam agora: para cada jogador que controla o token e para o próprio token.
 * Mesma referência se nada mudou.
 */
export function explore(c: VisionCtx & { explored?: Explored }, tokens: Token[]): Explored | undefined {
  if (!c.scene.vision) return c.explored
  let out = c.explored ?? {}
  const cell = exploreCell(c.scene.grid)
  for (const t of tokens) {
    const who = [...(t.layer === 'gm' ? [] : controllers(t, c.characters)), tokenMemory(t.id)]
    const cells = cellsOf(sightOf(c, t), cell)
    for (const pid of who) {
      const mine = out[pid] ?? {}
      const fresh = cells.filter((k) => !mine[k])
      if (!fresh.length) continue
      const next = { ...mine }
      for (const k of fresh) next[k] = 1
      out = { ...out, [pid]: next }
    }
  }
  return out
}
