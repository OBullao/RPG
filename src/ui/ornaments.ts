// Ornamentos da ficha em pixel art, um conjunto por grupo de classes.
// Cada tema tem: a faixa da borda (4 pixels de espessura, se repete), o enfeite do canto e o emblema da classe.
import { corner, dataUrl, overlay, transpose, type Palette, type Sprite } from './pixel'

export type Theme = 'ferro' | 'druida' | 'sagrado' | 'arcano' | 'clerigo' | 'batalha' | 'sombra' | 'brasao' | 'engenho'

export const CLASS_THEME: Record<string, Theme> = {
  Druida: 'druida',
  Paladino: 'sagrado',
  Cavaleiro: 'sagrado',
  Arcanista: 'arcano',
  Clérigo: 'clerigo',
  Bárbaro: 'batalha',
  Guerreiro: 'batalha',
  Lutador: 'batalha',
  Ladino: 'sombra',
  Bucaneiro: 'sombra',
  Caçador: 'sombra',
  Bardo: 'brasao',
  Nobre: 'brasao',
  Inventor: 'engenho',
}

const BASE: Palette = {
  k: '#0b0a09', n: '#1a1916', i: '#34332e', I: '#55544c', h: '#8a887c', a: '#e0a34a', A: '#f6d48a',
}

const blank = (w: number, h: number): Sprite => Array.from({ length: h }, () => '.'.repeat(w))
const put = (...layers: [Sprite, number, number][]) => layers.reduce((acc, [s, x, y]) => overlay(acc, s, x, y), blank(14, 14))

type Def = { pal: Palette; edge: Sprite; decor: Sprite; emblem?: Sprite; band: string; glow?: string }

// rebite de ferro com sombra
const PLATE: Sprite = ['kkkkkkkk', 'kIIIIIIk', 'kIiiiiik', 'kIihIiik', 'kIiIkiik', 'kIiiiiik', 'kiiiiiik', 'kkkkkkkk']

const DEFS: Record<Theme, Def> = {
  // sem classe: a moldura de ferro da mesa
  ferro: {
    band: '#1a1916',
    pal: {},
    edge: ['kkkkkkkk', 'IIIIIIIi', 'iiiiiiik', 'kkkkkkkk'],
    decor: PLATE,
  },

  // raízes retorcidas, musgo e folhas de outono
  druida: {
    band: '#1c1811',
    pal: { r: '#2e2116', R: '#4d3621', w: '#71512f', m: '#2c4a3a', M: '#4c7a52', o: '#9c3f22', y: '#c87a2a', Y: '#e3ad4a' },
    edge: ['kkkkkmMkkkkk', 'wRRrwRRrwRRr', 'RRrwRRrwRRrw', 'krkkkkkkkrkk'],
    // tronco cortado com anéis, musgo por cima e duas folhas de outono
    decor: put(
      [['..kkkk..', '.kwwwwk.', 'kwRRRRwk', 'kwRrrRwk', 'kwRrrRwk', 'kwRRRRwk', '.kwwwwk.', '..kkkk..'], 0, 0],
      [['.MM', 'MmM', 'Mm.'], 1, 0],
      [['kk...', 'kYyk.', 'kyYyk', '.kyok', '..kk.'], 8, 5],
      [['kk...', 'kook.', 'koyok', '.kook', '..kk.'], 4, 8],
      [['r'], 7, 5],
      [['r'], 5, 7],
    ),
    emblem: ['......kk...', '.....kMk...', '..kk.kMMk..', '.kMMkkMMMk.', '..kMMMMMk..', '.kkMMyMMMk.', 'kMMMMyMMk..', '.kMMyMMMMk.', '..kMyMMkk..', '...kykk....', '...ky......'],
  },

  // cantoneiras de aço, rebites, selo dourado e estandarte
  sagrado: {
    band: '#1a1b1e',
    pal: { s: '#5d6068', S: '#8f939c', W: '#c8ccd2', g: '#a8761e', G: '#e2b04a', c: '#5e1a1a', C: '#9a3030' },
    edge: ['kkkkkkkk', 'SSSSSSWS', 'ssssssGs', 'kkkkkkkk'],
    decor: put(
      [['kkkkkkkkk', 'kWSSSSSWk', 'kSsssssSk', 'kSsssssSk', 'kSsssssSk', 'kSsssssSk', 'kSsssssSk', 'kWsssssWk', 'kkkkkkkkk'], 0, 0],
      [['.kkk.', 'kGAGk', 'kAGgk', 'kGggk', '.kkk.'], 2, 2],
      [['kCck', 'kCck', 'kCck', 'kCck', 'k..k'], 4, 9],
    ),
    emblem: ['kkkkkkkkkkk', 'kWSSSSSSSsk', 'kSsssGssssk', 'kSsGsGsGssk', 'kSssGAGsssk', 'kSGGAAAGGsk', '.kSsGAGssk.', '.kSGsGsGsk.', '..kSsGssk..', '...kSssk...', '....kkk....'],
  },

  // runas que brilham, círculo gravado e partículas soltas
  arcano: {
    band: '#16142a',
    glow: 'drop-shadow(0 0 5px #a9c4ff66)',
    pal: { v: '#221d3a', e: '#3a4560', E: '#6a7fa8', c: '#a9c4ff', C: '#e4eeff' },
    edge: ['kkkkkkkkkk', 'vcvvvvCcvv', 'vvcvcvvcvv', 'kkkkkkkkkk'],
    decor: put(
      [['..kEEEk..', '.kEvvvEk.', 'kEvvcvvEk', 'EvvcvcvvE', 'EvcvCvcvE', 'EvcccccvE', 'kEvvvvvEk', '.kEvvvEk.', '..kEEEk..'], 0, 0],
      [['C'], 11, 2],
      [['c'], 10, 6],
      [['C'], 7, 10],
      [['c'], 2, 11],
      [['C'], 5, 12],
    ),
    emblem: ['...kEEEk...', '.kEvvcvvEk.', '.EvvvcvvvE.', 'kEvvvcvvvEk', 'EvvvcCcvvvE', 'EcccCCCcccE', 'EvvvcCcvvvE', 'kEvvvcvvvEk', '.EvvvcvvvE.', '.kEvvcvvEk.', '...kEEEk...'],
  },

  // relicário com filigrana e uma lanterna sagrada com halo
  clerigo: {
    band: '#1d170f',
    glow: 'drop-shadow(0 0 6px #f6d48a55)',
    pal: { p: '#3a2c18', g: '#8a6418', G: '#d6a640', l: '#fff1c2', H: '#f6d48a66' },
    edge: ['kkkkkkkk', 'pGGppppA', 'GppGGGGp', 'kkkkkkkk'],
    decor: put(
      [['.HHHHH.', 'HH...HH', 'H.....H', 'H.....H', 'H.....H', 'H.....H', 'H.....H', 'HH...HH', '.HHHHH.'], 5, 5],
      [['g', 'g'], 8, 4],
      [['.kGk.', 'kGGGk', 'kAlAk', 'klllk', 'kAlAk', 'kGGGk', '.kkk.'], 6, 6],
      [['kkkkkk', 'kGgGGk', 'kgAgGk', 'kGgAgk', 'kGGgGk', 'kkkkkk'], 0, 0],
    ),
    emblem: ['...HHHHH...', '.HH.kGk.HH.', '.H.kGGGk.H.', 'H..kAlAk..H', 'H..klllk..H', 'H..klllk..H', 'H..kAlAk..H', '.H.kGGGk.H.', '.HH.kkk.HH.', '...HHHHH...', '...........'],
  },

  // ferro batido, marcas de batalha, ferrugem e cravos
  batalha: {
    band: '#191816',
    pal: { u: '#6e3220', U: '#94492a', w: '#6b4a2e' },
    edge: ['kkkkkkkkkk', 'IhIIIIuIIi', 'iiIikiiiUi', 'kkkkkkkkkk'],
    decor: put(
      [['kkkkkkkk', 'kIhIIIuk', 'khiiiiUk', 'kIikiiik', 'kIiikiik', 'kIiiikik', 'kuiiiiik', 'kkkkkkkk'], 0, 0],
      [['k..', 'Ik.', 'hIk', 'Ik.', 'k..'], 8, 1],
      [['kIhIk', '.kIk.', '..k..'], 4, 8],
    ),
    emblem: ['.....k.....', '..kk.k.kk..', '.kIhkIkhIk.', 'kIhIkIkIhIk', 'kIhIIIIIhIk', 'kIhIkIkIhIk', '.kIhkIkhIk.', '..kk.w.kk..', '.....w.....', '.....w.....', '....kwk....'],
  },

  // adaga, corda trançada e pena escura
  sombra: {
    band: '#131615',
    pal: { p: '#6b5636', P: '#a08458', s: '#5d6068', S: '#a9adb5', W: '#e0e3e8', f: '#1f2a2a', F: '#3d5a55' },
    edge: ['kkkkkkkkk', 'PPpPPpPPp', 'PpPPpPPpP', 'kkkkkkkkk'],
    decor: put(
      [['.Ff.', 'fFFf', 'fFFf', 'fFFf', '.FFf', '.fF.', '..F.', '..P.'], 0, 5],
      [['k.........', '.P........', '..p.......', '...p.S....', '....S.....', '...S.W....', '.....SW...', '......SW..', '.......SW.', '.........S'], 1, 1],
    ),
    emblem: ['.....W.....', '....SWs....', '....SWs....', '....SWs....', '....SWs....', '..kSSSSSk..', '....kpk....', '....kPk....', '....kpk....', '....kPk....', '....kkk....'],
  },

  // arabescos de ouro velho e brasão
  brasao: {
    band: '#1e1012',
    pal: { g: '#7d5a1a', G: '#c99a3c', c: '#3e1016', C: '#8c2a36' },
    edge: ['kkkkkkkk', 'cGGccccA', 'GccGGGGc', 'kkkkkkkk'],
    decor: put(
      [['.GG.', 'G..G', 'G.A.', '.G..'], 8, 1],
      [transpose(['.GG.', 'G..G', 'G.A.', '.G..']), 1, 9],
      [['kGGGGGk', 'GCCACCG', 'GCAcACG', 'GACCCAG', 'GCCACCG', '.GCCCG.', '..GCG..', '...G...'], 1, 1],
    ),
    emblem: ['GG.......GG', 'G.GGGGGGG.G', '.G.A.A.A.G.', '.G.A.A.A.G.', '..GA.A.AG..', '..GA.A.AG..', '..GA.A.AG..', '..GA.A.AG..', '...GGGGG...', '....GgG....', '...ggggg...'],
  },

  // engrenagens de latão, cano de cobre e parafusos
  engenho: {
    band: '#1c1510',
    pal: { c: '#7a4526', C: '#b8693a', O: '#e39a5e', b: '#9c8030', B: '#cdb35a' },
    edge: ['kkkkkkkk', 'OOOOOBbO', 'CCCCCbBC', 'kkkkkkkk'],
    decor: put(
      [['...kBk...', '.kkBBBkk.', '.kBBbBBk.', 'kBBbkbBBk', 'BBbk.kbBB', 'kBBbkbBBk', '.kBBbBBk.', '.kkBBBkk.', '...kBk...'], 0, 0],
      [['.kCk.', 'kCOCk', 'COkOC', 'kCOCk', '.kCk.'], 7, 7],
      [['hI', 'Ik'], 11, 1],
      [['hI', 'Ik'], 1, 11],
    ),
    emblem: ['....kCk....', '.kk.kCk.kk.', '.kCkCCCkCk.', '..kCCCCCk..', 'kkCCkkkCCkk', 'kCCCk.kCCCk', 'kkCCkkkCCkk', '..kCCCCCk..', '.kCkcOckCk.', '.kk.kck.kk.', '....kck....'],
  },
}

export type Ornament = {
  band: string
  glow?: string
  corner: string // url(...) do canto de cima à esquerda (os outros são espelhados)
  edgeH: string
  edgeV: string
  edgeW: number // largura do ladrilho da faixa, em pixels da arte
  emblem?: string
}

const SIZE = 14 // canto: 14 × 14 pixels da arte
const cache = new Map<Theme, Ornament>()

export function ornament(theme: Theme): Ornament {
  const hit = cache.get(theme)
  if (hit) return hit
  const d = DEFS[theme]
  const pal = { ...BASE, ...d.pal }
  const o: Ornament = {
    band: d.band,
    glow: d.glow,
    corner: dataUrl(corner(d.edge, d.decor, SIZE), pal),
    edgeH: dataUrl(d.edge, pal),
    edgeV: dataUrl(transpose(d.edge), pal),
    edgeW: d.edge[0].length,
    emblem: d.emblem && dataUrl(d.emblem, pal),
  }
  cache.set(theme, o)
  return o
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Tema pela classe da ficha. Texto livre ("Ladino/Bardo", "multiclasse") usa a primeira classe que aparecer. */
export function themeOf(cls?: string): Theme {
  if (!cls) return 'ferro'
  const t = plain(cls)
  const hit = Object.keys(CLASS_THEME)
    .map((k) => [k, t.indexOf(plain(k))] as const)
    .filter(([, i]) => i >= 0)
    .sort((a, b) => a[1] - b[1])[0]
  return hit ? CLASS_THEME[hit[0]] : 'ferro'
}

/** Para os testes: toda arte retangular e só com cores da paleta. */
export function spriteProblems(): string[] {
  const out: string[] = []
  for (const [name, d] of Object.entries(DEFS)) {
    const pal = { ...BASE, ...d.pal }
    for (const [part, s] of [['edge', d.edge], ['decor', d.decor], ['emblem', d.emblem]] as [string, Sprite | undefined][]) {
      if (!s) continue
      if (s.some((r) => r.length !== s[0].length)) out.push(`${name}.${part}: linhas de tamanhos diferentes`)
      for (const ch of s.join('')) if (ch !== '.' && !pal[ch]) out.push(`${name}.${part}: cor "${ch}" fora da paleta`)
    }
    if (d.edge.length !== 4) out.push(`${name}.edge: a faixa tem de ter 4 pixels`)
  }
  return out
}
