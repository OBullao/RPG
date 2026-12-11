// Uma única função muda a campanha (reduce). O Mestre aplica as próprias ações direto
// e só aplica as dos jogadores se allowed() deixar. viewFor() corta o que cada jogador não pode ver.
import { refreshTurn } from './actions'
import { cellBox } from './aim'
import { fogged, opCovers } from './fog'
import { cellOf } from './grid'
import { CONDITIONS, MARKERS, ORIGIN_BENEFITS, SIZE_RULES, toggleOriginBenefit, tokenBars, uid, withAuto } from './rules'
import type { Action, Campaign, Character, Explored, FogOp, Grid, Id, Marker, Scene, SceneAction, SceneData, TerrainKind, Token } from './types'
import { cellKey, controllers, explore, exploreCell, pathBetween, pointSeen, seenBy, sightOf, tokenMemory, torchOf } from './vision'

export const GM = 'gm'
/** "Todos os jogadores": usado pelo Mestre para ver o que a mesa inteira enxerga. Nunca vem da rede. */
export const ALL = '*'
const LOG_MAX = 400 // passou disso, corta para os 300 mais novos (de uma vez, para o diff não reenviar tudo a cada mensagem)

/** O que o jogador pode mudar numa ficha travada. */
export const FREE_KEYS: (keyof Character)[] = ['pv', 'pvTemp', 'pm', 'pmTemp', 'items', 'money', 'notes', 'torch']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const onlyKeys = (o: object, keys: string[]) => Object.keys(o).every((k) => keys.includes(k))
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const CONDITION_NAMES = new Set(CONDITIONS.map((x) => x.name))

export const canMove = (c: Campaign, pid: Id, t: Token) =>
  pid === GM ||
  (pid === ALL
    ? t.controlledBy.length > 0 || !!(t.characterId && c.characters[t.characterId]?.owner)
    : t.controlledBy.includes(pid) || (!!t.characterId && c.characters[t.characterId]?.owner === pid))

/** Pode girar o cone do token? Quem move gira, a menos que o Mestre tenha travado. */
export const canRotate = (c: Campaign, pid: Id, t: Token) => pid === GM || (!t.lockFacing && canMove(c, pid, t))

/** Raça, classe, origem, divindade e tamanho: o jogador escolhe uma vez, na criação; depois só o Mestre muda. */
export const ONCE_KEYS: (keyof Character)[] = ['race', 'className', 'origin', 'deity', 'size']
const chosen = (v: unknown) => (typeof v === 'string' ? v.trim() !== '' : v !== undefined && v !== null)
export const onceLocked = (ch: Character, key: keyof Character) => ONCE_KEYS.includes(key) && chosen(ch[key])

export const canEditChar = (ch: Character, pid: Id, key: keyof Character) =>
  pid === GM || (ch.owner === pid && !onceLocked(ch, key) && (!ch.locked || FREE_KEYS.includes(key)))

export const canEditMarker = (pid: Id, m: Marker) => pid === GM || (!!m.owner && m.owner === pid)

const validMarker = (m: unknown): m is Marker =>
  isObj(m) && typeof m.id === 'string' && /^m_\w{1,40}$/.test(m.id) && typeof m.kind === 'string' && m.kind in MARKERS &&
  ['circle', 'square', 'cone', 'line'].includes(m.shape as string) && Array.isArray(m.points) && m.points.length === 4 &&
  m.points.every(isNum) && (m.label === undefined || (typeof m.label === 'string' && m.label.length <= 40))

export function allowed(c: Campaign, pid: Id, a: Action): boolean {
  if (pid === GM) return true
  if (!isObj(a) || typeof a.type !== 'string') return false
  if ((a as { scene?: unknown }).scene !== undefined) return false // jogador só mexe no mapa ao vivo
  switch (a.type) {
    case 'token/patch': {
      const t = c.tokens[a.id]
      if (!t || t.layer === 'gm' || !isObj(a.patch) || !canMove(c, pid, t) || !onlyKeys(a.patch, ['x', 'y', 'conditions', 'facing', 'torch'])) return false
      if ('torch' in a.patch && typeof a.patch.torch !== 'boolean' && a.patch.torch !== undefined) return false
      if ('x' in a.patch || 'y' in a.patch) if (!isNum(a.patch.x) || !isNum(a.patch.y)) return false
      if ('facing' in a.patch && (!isNum(a.patch.facing) || !canRotate(c, pid, t))) return false
      if ('conditions' in a.patch) {
        const cs = a.patch.conditions
        if (!c.perms.conditions || !Array.isArray(cs) || cs.length > 40 || !cs.every((x) => CONDITION_NAMES.has(x))) return false
      }
      return true
    }
    case 'marker/upsert': {
      const m = a.marker
      const old = validMarker(m) ? c.markers[m.id] : undefined
      return c.perms.markers && validMarker(m) && m.owner === pid && m.layer === undefined && (!old || old.owner === pid)
    }
    case 'marker/remove': {
      const m = c.markers[a.id]
      return !!m && m.owner === pid
    }
    case 'char/upsert': {
      const ch = a.char
      return isObj(ch) && typeof ch.id === 'string' && !c.characters[ch.id] && ch.owner === pid && ch.npc === false &&
        ch.locked === false && typeof ch.name === 'string' && isObj(ch.attrs) && isObj(ch.skills)
    }
    case 'char/originPick': {
      const ch = c.characters[a.id]
      const b = ch?.origin ? ORIGIN_BENEFITS[ch.origin] : undefined
      return !!ch && !!b && ch.owner === pid && !ch.npc && !ch.locked && (a.kind === 'pericia' ? b.skills : b.powers).includes(a.benefit)
    }
    case 'char/patch': {
      const ch = c.characters[a.id]
      if (!ch || ch.npc || !isObj(a.patch)) return false
      if (!ch.owner) return onlyKeys(a.patch, ['owner']) && a.patch.owner === pid // pegar uma ficha livre
      if (ch.owner !== pid || Object.keys(a.patch).some((k) => ['id', 'owner', 'npc', 'locked'].includes(k))) return false
      if (Object.keys(a.patch).some((k) => onceLocked(ch, k as keyof Character))) return false
      return !ch.locked || onlyKeys(a.patch, FREE_KEYS)
    }
    default:
      return false
  }
}

const without = <T,>(rec: Record<Id, T>, id: Id) => {
  const { [id]: _gone, ...rest } = rec
  return rest
}

export const activeData = (c: Campaign): SceneData => ({
  id: c.sceneId, name: c.sceneName, scene: c.scene, tokens: c.tokens, markers: c.markers, fog: c.fog, walls: c.walls, doors: c.doors, explored: c.explored,
})
const putActive = (c: Campaign, d: SceneData): Campaign => ({
  ...c, sceneId: d.id, sceneName: d.name, scene: d.scene, tokens: d.tokens, markers: d.markers, fog: d.fog, walls: d.walls, doors: d.doors, explored: d.explored,
})

/** Aplica f ao mapa sid (o ao vivo, se sid vazio). */
export function withScene(c: Campaign, sid: Id | undefined, f: (d: SceneData) => SceneData): Campaign {
  if (!sid || sid === c.sceneId) return putActive(c, f(activeData(c)))
  const d = c.scenes[sid]
  return d ? { ...c, scenes: { ...c.scenes, [sid]: f(d) } } : c
}

/** A campanha como se o mapa sid estivesse ao vivo (Mestre editando ou pré-visualizando). */
export function asActive(c: Campaign, sid: Id | undefined): Campaign {
  if (!sid || sid === c.sceneId || !c.scenes[sid]) return c
  const { [sid]: d, ...rest } = c.scenes
  return putActive({ ...c, scenes: { ...rest, [c.sceneId]: activeData(c) } }, d)
}

/** Token mudou: o que ele via antes e o que vê agora entram no explorado de quem o controla. */
const moved = (d: SceneData, chars: Record<Id, Character>, before: Token | undefined, after: Token): SceneData => {
  const explored = explore({ ...d, characters: chars }, before ? pathBetween(before, after, d.scene.grid) : [after])
  return explored === d.explored ? d : { ...d, explored }
}

function reduceScene(d: SceneData, a: SceneAction, chars: Record<Id, Character>): SceneData {
  switch (a.type) {
    case 'scene/patch':
      return { ...d, scene: { ...d.scene, ...a.patch } }
    case 'scene/rename':
      return { ...d, name: a.name }
    case 'token/upsert':
      return moved({ ...d, tokens: { ...d.tokens, [a.token.id]: a.token } }, chars, d.tokens[a.token.id], a.token)
    case 'token/patch': {
      const t = d.tokens[a.id]
      if (!t) return d
      const n = { ...t, ...a.patch }
      // condição tirada leva junto a contagem de rodadas dela
      if (a.patch.conditions && n.condTurns) n.condTurns = Object.fromEntries(Object.entries(n.condTurns).filter(([k]) => n.conditions!.includes(k)))
      return moved({ ...d, tokens: { ...d.tokens, [a.id]: n } }, chars, t, n)
    }
    case 'token/remove':
      return { ...d, tokens: without(d.tokens, a.id) }
    case 'marker/upsert':
      return { ...d, markers: { ...d.markers, [a.marker.id]: a.marker } }
    case 'marker/remove':
      return { ...d, markers: without(d.markers, a.id) }
    case 'fog/op': {
      // usar o pincel liga a névoa; cobrir de novo também apaga o explorado ali
      const n = { ...d, fog: { enabled: true, ops: [...d.fog.ops, a.op] } }
      if (a.op.mode !== 'hide' || !d.explored) return n
      const cell = exploreCell(d.scene.grid)
      const explored = mapValues(d.explored, (cells) => {
        const keep = Object.keys(cells).filter((k) => {
          const [cx, cy] = k.split(',').map(Number)
          return !opCovers(a.op, (cx + 0.5) * cell, (cy + 0.5) * cell)
        })
        return keep.length === Object.keys(cells).length ? cells : (Object.fromEntries(keep.map((k) => [k, 1])) as Record<string, 1>)
      })
      return { ...n, explored }
    }
    case 'fog/set':
      return { ...d, fog: a.fog }
    case 'wall/add':
      return { ...d, walls: [...d.walls, ...a.walls] }
    case 'wall/set':
      return { ...d, walls: a.walls }
    case 'explored/reset':
      return { ...d, explored: {} }
    case 'door/set':
      return { ...d, doors: a.doors }
    case 'door/toggle': {
      const doors = (d.doors ?? []).map((x) => (x.id === a.id ? { ...x, open: !x.open || undefined } : x))
      const n = { ...d, doors }
      // abriu: o que os tokens passam a enxergar entra no explorado
      const explored = explore({ ...n, characters: chars }, Object.values(n.tokens))
      return explored === n.explored ? n : { ...n, explored }
    }
    case 'scene/rescale':
      return rescale(d, a.k, a.grid)
  }
}

const mapValues = <T,>(rec: Record<Id, T>, f: (v: T) => T) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, f(v)]))

/**
 * Mapa k vezes maior (ou menor). O desenho do mapa (paredes, portas, névoa, explorado) cresce junto; tokens e
 * marcadores andam junto, mas mantêm o tamanho em quadrados, porque a grade não muda.
 */
function rescale(d: SceneData, k: number, grid?: SceneData['scene']['grid'] | Partial<SceneData['scene']['grid']>): SceneData {
  if (!(k > 0) || !Number.isFinite(k)) return d
  const s = (n: number) => Math.round(n * k)
  const sp = (p: number[]) => p.map(s)
  const explored = d.explored && mapValues(d.explored, (cells) => {
    const out: Record<string, 1> = {}
    for (const key of Object.keys(cells)) {
      const [cx, cy] = key.split(',').map(Number)
      const [x0, y0] = [Math.floor(cx * k), Math.floor(cy * k)]
      for (let x = x0; x <= Math.max(x0, Math.ceil((cx + 1) * k) - 1); x++)
        for (let y = y0; y <= Math.max(y0, Math.ceil((cy + 1) * k) - 1); y++) out[`${x},${y}`] = 1
    }
    return out
  })
  return {
    ...d,
    scene: {
      ...d.scene,
      mapScale: Math.round(d.scene.mapScale * k * 10000) / 10000,
      grid: { ...d.scene.grid, ...grid },
      terrain: d.scene.terrain && rescaleTerrain(d.scene.terrain, d.scene.grid, { ...d.scene.grid, ...grid }, k),
    },
    tokens: mapValues(d.tokens, (t) => ({ ...t, x: s(t.x), y: s(t.y) })),
    markers: mapValues(d.markers, (m) => {
      const [x, y] = [s(m.points[0]), s(m.points[1])]
      return { ...m, points: [x, y, x + m.points[2] - m.points[0], y + m.points[3] - m.points[1]] }
    }),
    walls: d.walls.map(sp),
    doors: d.doors?.map((x) => ({ ...x, p: sp(x.p) })),
    fog: { ...d.fog, ops: d.fog.ops.map((o) => ({ ...o, points: sp(o.points), size: o.size && o.size * k })) },
    explored,
  }
}

/** Terreno pintado acompanha o mapa: cada quadrado novo cujo centro cai dentro do antigo (aumentado ou diminuído) herda o tipo. */
function rescaleTerrain(t: Record<string, TerrainKind>, from: Grid, to: Grid, k: number) {
  const out: Record<string, TerrainKind> = {}
  for (const [key, kind] of Object.entries(t)) {
    const b = cellBox(from, key).map((v) => v * k)
    const mid = cellOf(to, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    let any = false
    if (to.type === 'square') {
      const [c0, r0] = cellOf(to, b[0], b[1]), [c1, r1] = cellOf(to, b[2], b[3])
      for (let x = c0; x <= c1; x++)
        for (let y = r0; y <= r1; y++) {
          const [cx, cy] = [to.offsetX + (x + 0.5) * to.size, to.offsetY + (y + 0.5) * to.size]
          if (cx >= b[0] && cx < b[2] && cy >= b[1] && cy < b[3]) (out[`${x},${y}`] = kind), (any = true)
        }
    }
    if (!any) out[mid.join(',')] = kind
  }
  return out
}

export function reduce(c: Campaign, a: Action): Campaign {
  switch (a.type) {
    case 'scene/patch':
    case 'scene/rename':
    case 'token/upsert':
    case 'token/patch':
    case 'token/remove':
    case 'marker/upsert':
    case 'marker/remove':
    case 'fog/op':
    case 'fog/set':
    case 'wall/add':
    case 'wall/set':
    case 'explored/reset':
    case 'scene/rescale':
    case 'door/set':
    case 'door/toggle': {
      const n = withScene(c, a.scene, (d) => reduceScene(d, a, c.characters))
      if (a.type !== 'token/remove' || (a.scene && a.scene !== c.sceneId)) return n
      const entries = n.initiative.entries.map((e) => (e.tokenId === a.id ? { ...e, tokenId: undefined } : e))
      return { ...n, initiative: { ...n.initiative, entries } }
    }
    case 'scenes/add':
      return a.data.id === c.sceneId ? c : { ...c, scenes: { ...c.scenes, [a.data.id]: a.data } }
    case 'scenes/activate':
      return asActive(c, a.id)
    case 'scenes/remove':
      return a.id === c.sceneId ? c : { ...c, scenes: without(c.scenes, a.id) }
    case 'campaign/patch':
      return { ...c, ...a.patch }
    case 'char/upsert':
      return { ...c, characters: { ...c.characters, [a.char.id]: a.char } }
    case 'char/patch': {
      const ch = c.characters[a.id]
      if (!ch) return c
      const n = { ...c, characters: { ...c.characters, [a.id]: { ...ch, ...withAuto(ch, a.patch) } } }
      const sq = a.patch.size && a.patch.size !== ch.size ? SIZE_RULES[a.patch.size]?.squares : undefined
      if (!sq) return n
      // tamanho novo na ficha: os tokens ligados a ela passam a ocupar o espaço da Tabela 1-21, em todos os mapas
      const resize = (d: SceneData): SceneData => ({ ...d, tokens: mapValues(d.tokens, (t) => (t.characterId === a.id ? { ...t, size: sq } : t)) })
      return { ...withScene(n, undefined, resize), scenes: mapValues(n.scenes, resize) }
    }
    case 'char/originPick': {
      const ch = c.characters[a.id]
      return ch ? { ...c, characters: { ...c.characters, [a.id]: { ...ch, ...toggleOriginBenefit(ch, a.kind, a.benefit) } } } : c
    }
    case 'char/remove': {
      // desliga a ficha dos tokens em todos os mapas
      const unlink = (d: SceneData): SceneData => ({
        ...d,
        tokens: Object.fromEntries(Object.entries(d.tokens).map(([id, t]) => [id, t.characterId === a.id ? { ...t, characterId: undefined } : t])),
      })
      const n = withScene(c, undefined, unlink)
      return { ...n, characters: without(c.characters, a.id), scenes: Object.fromEntries(Object.entries(c.scenes).map(([id, d]) => [id, unlink(d)])) }
    }
    case 'init/set': {
      const n = { ...c, initiative: a.initiative }
      const now = a.initiative.entries[a.initiative.turn]
      if (!now?.tokenId || now.id === c.initiative.entries[c.initiative.turn]?.id) return n
      return refreshTurn(tickConditions(n, now.tokenId), now.tokenId) // na sua vez, todas as ações acendem
    }
    case 'log/push': {
      const log = [...c.log, a.entry]
      return { ...c, log: log.length > LOG_MAX ? log.slice(-300) : log }
    }
    case 'player/upsert':
      return {
        ...c,
        players: { ...c.players, [a.player.id]: a.player },
        secrets: { ...c.secrets, [a.player.id]: a.secret },
      }
    case 'perms/set':
      return { ...c, perms: a.perms }
    case 'handout/upsert':
      return { ...c, handouts: { ...c.handouts, [a.handout.id]: a.handout } }
    case 'handout/remove':
      return { ...c, handouts: without(c.handouts, a.id) }
    case 'audio/set':
      return { ...c, audio: a.audio }
    case 'gmNotes/set':
      return { ...c, gmNotes: a.text }
    case 'bestiary/set': {
      const { [a.id]: _old, ...rest } = c.bestiary ?? {}
      return { ...c, bestiary: a.beast ? { ...rest, [a.id]: a.beast } : rest }
    }
    case 'classNotes/set': {
      const cur = c.classNotes?.[a.cls] ?? {}
      return { ...c, classNotes: { ...c.classNotes, [a.cls]: { ...cur, [a.level]: a.text } } }
    }
  }
}

/** Começo do turno do token: as condições com prazo perdem uma rodada; as que chegam a 0 saem e a mesa fica sabendo. */
function tickConditions(c: Campaign, id: Id): Campaign {
  const t = c.tokens[id]
  if (!t?.condTurns || !Object.keys(t.condTurns).length) return c
  const condTurns: Record<string, number> = {}
  const ended: string[] = []
  for (const [k, n] of Object.entries(t.condTurns)) {
    if (!t.conditions?.includes(k)) continue
    if (n <= 1) ended.push(k)
    else condTurns[k] = n - 1
  }
  const conditions = (t.conditions ?? []).filter((k) => !ended.includes(k))
  const tokens = { ...c.tokens, [id]: { ...t, conditions, condTurns } }
  if (!ended.length) return { ...c, tokens }
  const entry = { id: uid('l_'), at: Date.now(), authorId: GM, author: t.name, kind: 'system' as const, text: `${t.name}: acabou ${ended.join(', ')}.`, hidden: t.layer === 'gm' || undefined }
  return { ...c, tokens, log: [...c.log, entry] }
}

const HIDDEN_BARS = { pv: 0, pvMax: 0, pm: 0, pmMax: 0 }

/** Centro de um marcador (para saber se está sob a névoa). */
const markerCenter = (m: Marker) => (m.shape === 'circle' ? [m.points[0], m.points[1]] : [(m.points[0] + m.points[2]) / 2, (m.points[1] + m.points[3]) / 2])

const NO_SCENES = {}
const NO_EXPLORED: Explored = {}
/** Explorado de um jogador; para "todos", a soma de todos os jogadores (sem a memória de cada token). */
function exploredOf(e: Explored | undefined, pid: Id) {
  if (!e) return undefined
  if (pid !== ALL) return e[pid]
  return Object.assign({}, ...Object.entries(e).filter(([k]) => !k.startsWith('t:')).map(([, v]) => v)) as Record<string, 1>
}
const NO_WALLS: number[][] = []

const bbox = (p: number[], pad = 0) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i + 1 < p.length; i += 2) (x0 = Math.min(x0, p[i])), (x1 = Math.max(x1, p[i])), (y0 = Math.min(y0, p[i + 1])), (y1 = Math.max(y1, p[i + 1]))
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad]
}

/**
 * Mapa com névoa ou cone: o jogador não recebe a imagem inteira, só os pedaços que tocam o que ele já viu,
 * o que ele vê agora e o que o Mestre revelou (assim não dá para espiar a parte coberta).
 */
function sceneFor(c: Campaign, sight: number[][] | undefined, mine: Record<string, 1> | undefined): Scene {
  const s = c.scene
  const t = s.tiles
  if ((!c.fog.enabled && !s.vision) || !t || t.of !== s.mapAsset) return s
  const k = s.mapScale
  const side = t.size * k // lado de um pedaço no mapa
  const cols = Math.ceil(t.w / t.size)
  const rows = Math.ceil(t.h / t.size)
  const show = new Set<number>()
  const area = ([x0, y0, x1, y1]: number[]) => {
    for (let cx = Math.max(0, Math.floor(x0 / side)); cx <= Math.min(cols - 1, Math.floor(x1 / side)); cx++)
      for (let cy = Math.max(0, Math.floor(y0 / side)); cy <= Math.min(rows - 1, Math.floor(y1 / side)); cy++) show.add(cy * cols + cx)
  }
  if (c.fog.enabled) c.fog.ops.filter((o: FogOp) => o.mode === 'reveal').forEach((o) => area(bbox(o.points, o.kind === 'brush' ? (o.size ?? 100) / 2 : 0)))
  sight?.forEach((p) => area(bbox(p)))
  if (mine) {
    const cell = exploreCell(s.grid)
    for (const key of Object.keys(mine)) {
      const [cx, cy] = key.split(',').map(Number)
      area([cx * cell, cy * cell, (cx + 1) * cell, (cy + 1) * cell])
    }
  }
  return { ...s, mapAsset: undefined, tiles: { ...t, ids: t.ids.map((id, i) => (show.has(i) ? id : '')) } }
}

export function viewFor(c: Campaign, pid: Id): Campaign {
  if (pid === GM) return c
  const { secrets: _secrets, gmNotes: _notes, bestiary: _beasts, doors: _doors, ...rest } = c
  // Com cone ligado: o jogador enxerga agora o cone + a percepção de 0,5 quadrado dos tokens dele (cortados pelas paredes).
  // O que ele já viu antes fica explorado: o mapa aparece escurecido, mas tokens ali só aparecem dentro da visão atual.
  const vision = !!c.scene.vision
  const sight = vision ? Object.values(c.tokens).filter((t) => t.layer !== 'gm' && canMove(c, pid, t)).flatMap((t) => sightOf(c, t)) : undefined
  const mine = vision ? exploredOf(c.explored, pid) : undefined
  const cell = exploreCell(c.scene.grid)
  const revealed = (x: number, y: number) => (c.fog.enabled ? !fogged(c.fog, x, y) : !vision)
  const known = (x: number, y: number) => revealed(x, y) || !!mine?.[cellKey(x, y, cell)] || (!!sight && pointSeen(sight, x, y))
  const characters = Object.fromEntries(
    Object.entries(c.characters)
      .filter(([, ch]) => !ch.npc)
      .map(([id, ch]) => [id, ch.owner === pid ? ch : { ...ch, notes: '' }]),
  )
  const tokens = Object.fromEntries(
    Object.entries(c.tokens)
      .filter(([, t]) => t.layer !== 'gm' && (canMove(c, pid, t) || (sight ? seenBy(sight, t, c.scene.grid) : revealed(t.x, t.y))))
      .map(([id, t]) => {
        const seeBars = t.showBars || canMove(c, pid, t)
        // tocha vem resolvida (a ficha de NPC não vai ao jogador): para o brilho aparecer na tela dele
        const torch = torchOf(c, t)
        const real = tokenBars(c, t)
        return [id, { ...t, threat: undefined, torch: torch > 0 || undefined, torchRange: torch || undefined, bars: seeBars ? real : HIDDEN_BARS, down: (real.pvMax > 0 && real.pv <= 0) || undefined, characterId: t.characterId && characters[t.characterId] ? t.characterId : undefined }]
      }),
  )
  const markers = Object.fromEntries(
    Object.entries(c.markers).filter(([, m]) => {
      if (m.layer === 'gm') return false
      const [x, y] = markerCenter(m)
      return m.owner === pid || known(x, y)
    }),
  )
  const handouts = Object.fromEntries(Object.entries(c.handouts).filter(([, h]) => h.shown && (h.to.length === 0 || h.to.includes(pid))))
  // iniciativa: quem está na Camada do Mestre não aparece na lista dos jogadores (turno dele: ninguém aceso)
  const activeId = c.initiative.entries[c.initiative.turn]?.id
  const entries = c.initiative.entries.filter((e) => !(e.tokenId && c.tokens[e.tokenId]?.layer === 'gm'))
  const initiative =
    entries.length === c.initiative.entries.length ? c.initiative : { ...c.initiative, entries, turn: entries.findIndex((e) => e.id === activeId) }
  return { ...rest, scene: sceneFor(c, sight, mine), scenes: NO_SCENES, walls: NO_WALLS, sight, explored: mine ? { [pid]: mine } : NO_EXPLORED, characters, tokens, markers, handouts, initiative, log: c.log.filter((e) => !e.hidden && (!e.to || e.to === pid || e.authorId === pid)) }
}

/** Mestre olhando pelos olhos de um token só (até um inimigo oculto): o token vira do "observador" e o resto segue a visão do jogador. */
export const VIEWER = '~olhos'
export const TOKEN_VIEW = 'tok:'
export function viewForToken(c: Campaign, id: Id): Campaign {
  const t = c.tokens[id]
  if (!t) return viewFor(c, VIEWER)
  // o que ele já viu: a memória do próprio token mais a dos jogadores que o controlam
  const memory = Object.assign({}, ...[tokenMemory(id), ...controllers(t, c.characters)].map((k) => c.explored?.[k] ?? {})) as Record<string, 1>
  return viewFor({ ...c, explored: { ...c.explored, [VIEWER]: memory }, tokens: { ...c.tokens, [id]: { ...t, controlledBy: [VIEWER], layer: undefined } } }, VIEWER)
}

/** Imagens e sons que essa versão da campanha usa (o Mestre envia cada um uma vez por jogador). */
export function assetRefs(c: Campaign): Id[] {
  const ids = [
    c.scene.mapAsset,
    ...(c.scene.tiles && !c.scene.mapAsset ? c.scene.tiles.ids : []),
    c.audio?.track,
    ...Object.values(c.tokens).map((t) => t.asset),
    ...Object.values(c.characters).map((ch) => ch.portrait),
    ...Object.values(c.handouts ?? {}).map((h) => h.image),
  ]
  return ids.filter((x): x is Id => !!x)
}
