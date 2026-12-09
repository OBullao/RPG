// Saber se um ponto está coberto pela névoa. O Mestre usa isso para nem enviar aos jogadores
// os tokens e marcadores escondidos (a névoa desenhada na tela, sozinha, dá para burlar).
import type { Campaign, FogOp } from './types'

export function inPoly(p: number[], x: number, y: number) {
  let inside = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [p[i], p[i + 1], p[j], p[j + 1]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function nearLine(p: number[], x: number, y: number, r: number) {
  const r2 = r * r
  if (p.length === 2) return (p[0] - x) ** 2 + (p[1] - y) ** 2 <= r2
  for (let i = 2; i + 1 < p.length; i += 2) {
    const [ax, ay, bx, by] = [p[i - 2], p[i - 1], p[i], p[i + 1]]
    const dx = bx - ax, dy = by - ay
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0
    if ((ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2 <= r2) return true
  }
  return false
}

export function opCovers(op: FogOp, x: number, y: number) {
  const p = op.points
  if (op.kind === 'rect') return x >= Math.min(p[0], p[2]) && x <= Math.max(p[0], p[2]) && y >= Math.min(p[1], p[3]) && y <= Math.max(p[1], p[3])
  if (op.kind === 'poly') return p.length >= 6 && inPoly(p, x, y)
  return nearLine(p, x, y, (op.size ?? 100) / 2)
}

// a mesma lista de névoa é consultada por vários jogadores a cada envio: guarda o resultado
const cache = new WeakMap<FogOp[], Map<string, boolean>>()

/** O ponto está escondido para os jogadores? A última operação que cobre o ponto decide. */
export function fogged(fog: Campaign['fog'], x: number, y: number): boolean {
  if (!fog.enabled) return false
  let memo = cache.get(fog.ops)
  if (!memo) cache.set(fog.ops, (memo = new Map()))
  const key = `${Math.round(x)},${Math.round(y)}`
  const hit = memo.get(key)
  if (hit !== undefined) return hit
  let hidden = true
  for (let i = fog.ops.length - 1; i >= 0; i--)
    if (opCovers(fog.ops[i], x, y)) {
      hidden = fog.ops[i].mode === 'hide'
      break
    }
  if (memo.size > 5000) memo.clear()
  memo.set(key, hidden)
  return hidden
}
