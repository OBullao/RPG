// Geometria da grade: quadrada ou hexagonal (pontas para cima). Distâncias em quadrados.
import type { Grid, MarkerShape, TerrainKind } from './types'

const R3 = Math.sqrt(3)

function hexRound(q: number, r: number): [number, number] {
  const s = -q - r
  let rq = Math.round(q), rr = Math.round(r)
  const rs = Math.round(s)
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s)
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return [rq, rr]
}

/** Célula do ponto: [coluna, linha] na quadrada, [q, r] axial na hexagonal. */
export function cellOf(g: Grid, x: number, y: number): [number, number] {
  const px = x - g.offsetX, py = y - g.offsetY
  if (g.type === 'square') return [Math.floor(px / g.size), Math.floor(py / g.size)]
  const R = g.size / R3
  const r = py / (1.5 * R)
  return hexRound(px / g.size - r / 2, r)
}

export function hexCenter(g: Grid, q: number, r: number): [number, number] {
  const R = g.size / R3
  return [g.offsetX + g.size * (q + r / 2), g.offsetY + 1.5 * R * r]
}

/** Alinha à grade. Tokens de tamanho par ficam no cruzamento das linhas. */
export function snapPoint(g: Grid, x: number, y: number, cells = 1): [number, number] {
  if (g.type === 'hex') {
    const [q, r] = cellOf(g, x, y)
    return hexCenter(g, q, r)
  }
  const s = g.size
  const shift = cells % 2 === 0 ? 0 : s / 2
  return [Math.round((x - g.offsetX - shift) / s) * s + shift + g.offsetX, Math.round((y - g.offsetY - shift) / s) * s + shift + g.offsetY]
}

/**
 * Quadrados percorridos num caminho [x0,y0,x1,y1,...].
 * Na quadrada, diagonais alternam 1 e 2 quadrados (1,5 m e 3 m), contando ao longo do caminho todo.
 */
export function pathCells(g: Grid, pts: number[]): number {
  let total = 0, diagonals = 0
  for (let i = 2; i + 1 < pts.length; i += 2) {
    const [a1, b1] = cellOf(g, pts[i - 2], pts[i - 1])
    const [a2, b2] = cellOf(g, pts[i], pts[i + 1])
    if (g.type === 'hex') {
      const dq = a2 - a1, dr = b2 - b1
      total += (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
      continue
    }
    const dx = Math.abs(a2 - a1), dy = Math.abs(b2 - b1)
    const d = Math.min(dx, dy)
    total += Math.max(dx, dy) + Math.floor((diagonals + d) / 2) - Math.floor(diagonals / 2)
    diagonals += d
  }
  return total
}

/** Quadrados a mais no caminho por terreno difícil ou água: cada quadrado desses em que se entra custa o dobro. */
export function terrainExtra(g: Grid, pts: number[], terrain?: Record<string, TerrainKind>): number {
  if (!terrain || pts.length < 4) return 0
  const seen = new Set([cellOf(g, pts[0], pts[1]).join(',')])
  let extra = 0
  for (let i = 2; i + 1 < pts.length; i += 2) {
    const [x0, y0, x1, y1] = [pts[i - 2], pts[i - 1], pts[i], pts[i + 1]]
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (g.size / 4)))
    for (let k = 1; k <= n; k++) {
      const key = cellOf(g, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n).join(',')
      if (seen.has(key)) continue
      seen.add(key)
      if (terrain[key] === 'dificil' || terrain[key] === 'agua') extra++
    }
  }
  return extra
}

export const meters = (cells: number, g: Grid) => `${(cells * g.meters).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`

/** Marcador alinhado à grade: origem no cruzamento das linhas e tamanho em quadrados inteiros. */
export function snapMarker(g: Grid, shape: MarkerShape, p: number[]): number[] {
  if (!g.snap) return p
  const [ax, ay] = snapPoint(g, p[0], p[1], 2)
  if (shape === 'square') return [ax, ay, ...snapPoint(g, p[2], p[3], 2)]
  const L = Math.max(1, Math.round(Math.hypot(p[2] - p[0], p[3] - p[1]) / g.size)) * g.size
  const a = Math.atan2(p[3] - p[1], p[2] - p[0])
  return [ax, ay, ax + Math.cos(a) * L, ay + Math.sin(a) * L]
}

/** Tamanho do marcador em metros, para a etiqueta. */
export function markerText(g: Grid, shape: MarkerShape, p: number[]) {
  const cells = (v: number) => Math.round(Math.abs(v) / g.size)
  if (shape === 'square') return `${meters(cells(p[2] - p[0]), g)} × ${meters(cells(p[3] - p[1]), g)}`
  const L = meters(cells(Math.hypot(p[2] - p[0], p[3] - p[1])), g)
  return { circle: `raio ${L}`, cone: `cone ${L}`, line: `linha ${L}` }[shape]
}

export const metersText =(cells: number, g: Grid) => `${(cells * g.meters).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m (${cells} ${cells === 1 ? 'quadrado' : 'quadrados'})`
