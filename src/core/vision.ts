// Cone de visão: o que um token enxerga agora, cortado pelas paredes que o Mestre desenhou.
import { inPoly } from './fog'
import type { Campaign, Grid, Token } from './types'

export const DEFAULT_VISION = { angle: 120, range: 18 } // graus, metros
export const DEFAULT_FACING = -90 // para cima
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

/** Visão do token no mapa ao vivo da campanha (vazio se o mapa não usa cone). */
export function tokenVision(c: Pick<Campaign, 'scene' | 'walls'>, t: Token): number[] {
  const v = t.vision ?? DEFAULT_VISION
  const g = c.scene.grid
  return visionPolygon(t.x, t.y, t.facing ?? DEFAULT_FACING, v.angle, (v.range / g.meters) * g.size, c.walls)
}

/** Algum dos polígonos alcança o token (centro ou beiradas)? */
export function seenBy(polys: number[][], t: Token, g: Grid) {
  const r = (t.size * g.size) / 2 * 0.7
  const probes = [[t.x, t.y], [t.x + r, t.y], [t.x - r, t.y], [t.x, t.y + r], [t.x, t.y - r]]
  return polys.some((p) => p.length >= 6 && probes.some(([px, py]) => inPoly(p, px, py)))
}
