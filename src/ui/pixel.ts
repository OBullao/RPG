// Pixel art desenhada em texto: cada caractere é um pixel, '.' é vazio.
// Vira um SVG pequeno (data URL) com shape-rendering crispEdges: nítido em qualquer escala e leve.

export type Sprite = string[]
export type Palette = Record<string, string>

/** SVG da matriz, juntando pixels vizinhos da mesma cor numa linha só (menos retângulos). */
export function svgOf(rows: Sprite, pal: Palette): string {
  const h = rows.length
  const w = rows[0]?.length ?? 0
  const byColor = new Map<string, string[]>()
  rows.forEach((row, y) => {
    let x = 0
    while (x < w) {
      const ch = row[x]
      if (ch === '.' || !pal[ch]) {
        x++
        continue
      }
      let end = x + 1
      while (end < w && row[end] === ch) end++
      const list = byColor.get(pal[ch]) ?? []
      list.push(`M${x} ${y}h${end - x}v1h${x - end}z`)
      byColor.set(pal[ch], list)
      x = end
    }
  })
  const paths = [...byColor].map(([fill, d]) => `<path fill="${fill}" d="${d.join('')}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">${paths}</svg>`
}

export const dataUrl = (rows: Sprite, pal: Palette) => `url("data:image/svg+xml,${encodeURIComponent(svgOf(rows, pal))}")`

/** Linhas viram colunas (a faixa de cima, deitada, vira a faixa do lado). */
export const transpose = (rows: Sprite): Sprite => Array.from({ length: rows[0].length }, (_, x) => rows.map((r) => r[x]).join(''))

/** Sobrepõe `top` em `base` a partir de (ox, oy); '.' deixa ver o de baixo. */
export function overlay(base: Sprite, top: Sprite, ox = 0, oy = 0): Sprite {
  return base.map((row, y) =>
    row
      .split('')
      .map((ch, x) => {
        const t = top[y - oy]?.[x - ox]
        return t && t !== '.' ? t : ch
      })
      .join(''),
  )
}

/** Canto de cima à esquerda: a faixa da borda nos dois sentidos, com o enfeite por cima. */
export function corner(edge: Sprite, decor: Sprite, size: number): Sprite {
  const t = edge.length // espessura da faixa
  const w = edge[0].length
  const base = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => (y < t ? edge[y][x % w] : x < t ? edge[x][y % w] : '.')).join(''),
  )
  return overlay(base, decor)
}
