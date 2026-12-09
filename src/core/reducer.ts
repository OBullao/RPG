// Uma única função muda a campanha (reduce). O Mestre aplica as próprias ações direto
// e só aplica as dos jogadores se allowed() deixar. viewFor() corta o que cada jogador não pode ver.
import { fogged } from './fog'
import { CONDITIONS, MARKERS, tokenBars, withAuto } from './rules'
import type { Action, Campaign, Character, Id, Marker, SceneAction, SceneData, Token } from './types'
import { pointSeen, seenBy, tokenVision } from './vision'

export const GM = 'gm'
/** "Todos os jogadores": usado pelo Mestre para ver o que a mesa inteira enxerga. Nunca vem da rede. */
export const ALL = '*'
const LOG_MAX = 400 // passou disso, corta para os 300 mais novos (de uma vez, para o diff não reenviar tudo a cada mensagem)

/** O que o jogador pode mudar numa ficha travada. */
export const FREE_KEYS: (keyof Character)[] = ['pv', 'pvTemp', 'pm', 'pmTemp', 'items', 'money', 'notes']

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

export const canEditChar = (ch: Character, pid: Id, key: keyof Character) =>
  pid === GM || (ch.owner === pid && (!ch.locked || FREE_KEYS.includes(key)))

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
      if (!t || t.layer === 'gm' || !isObj(a.patch) || !canMove(c, pid, t) || !onlyKeys(a.patch, ['x', 'y', 'conditions', 'facing'])) return false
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
    case 'char/patch': {
      const ch = c.characters[a.id]
      if (!ch || ch.npc || !isObj(a.patch)) return false
      if (!ch.owner) return onlyKeys(a.patch, ['owner']) && a.patch.owner === pid // pegar uma ficha livre
      if (ch.owner !== pid || Object.keys(a.patch).some((k) => ['id', 'owner', 'npc', 'locked'].includes(k))) return false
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
  id: c.sceneId, name: c.sceneName, scene: c.scene, tokens: c.tokens, markers: c.markers, fog: c.fog, walls: c.walls,
})
const putActive = (c: Campaign, d: SceneData): Campaign => ({
  ...c, sceneId: d.id, sceneName: d.name, scene: d.scene, tokens: d.tokens, markers: d.markers, fog: d.fog, walls: d.walls,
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

function reduceScene(d: SceneData, a: SceneAction): SceneData {
  switch (a.type) {
    case 'scene/patch':
      return { ...d, scene: { ...d.scene, ...a.patch } }
    case 'scene/rename':
      return { ...d, name: a.name }
    case 'token/upsert':
      return { ...d, tokens: { ...d.tokens, [a.token.id]: a.token } }
    case 'token/patch': {
      const t = d.tokens[a.id]
      return t ? { ...d, tokens: { ...d.tokens, [a.id]: { ...t, ...a.patch } } } : d
    }
    case 'token/remove':
      return { ...d, tokens: without(d.tokens, a.id) }
    case 'marker/upsert':
      return { ...d, markers: { ...d.markers, [a.marker.id]: a.marker } }
    case 'marker/remove':
      return { ...d, markers: without(d.markers, a.id) }
    case 'fog/op':
      return { ...d, fog: { ...d.fog, ops: [...d.fog.ops, a.op] } }
    case 'fog/set':
      return { ...d, fog: a.fog }
    case 'wall/add':
      return { ...d, walls: [...d.walls, ...a.walls] }
    case 'wall/set':
      return { ...d, walls: a.walls }
  }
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
    case 'wall/set': {
      const n = withScene(c, a.scene, (d) => reduceScene(d, a))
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
      return ch ? { ...c, characters: { ...c.characters, [a.id]: { ...ch, ...withAuto(ch, a.patch) } } } : c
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
    case 'init/set':
      return { ...c, initiative: a.initiative }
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
    case 'classNotes/set': {
      const cur = c.classNotes?.[a.cls] ?? {}
      return { ...c, classNotes: { ...c.classNotes, [a.cls]: { ...cur, [a.level]: a.text } } }
    }
  }
}

const HIDDEN_BARS = { pv: 0, pvMax: 0, pm: 0, pmMax: 0 }

/** Centro de um marcador (para saber se está sob a névoa). */
const markerCenter = (m: Marker) => (m.shape === 'circle' ? [m.points[0], m.points[1]] : [(m.points[0] + m.points[2]) / 2, (m.points[1] + m.points[3]) / 2])

const NO_SCENES = {}
const NO_WALLS: number[][] = []

export function viewFor(c: Campaign, pid: Id): Campaign {
  if (pid === GM) return c
  const { secrets: _secrets, gmNotes: _notes, ...rest } = c
  // cone de visão: o que os tokens do jogador enxergam agora (calculado aqui, as paredes nem saem do Mestre)
  const sight = c.scene.vision
    ? Object.values(c.tokens).filter((t) => t.layer !== 'gm' && canMove(c, pid, t)).map((t) => tokenVision(c, t))
    : undefined
  // coberto = sob a névoa do Mestre; com cone ligado e névoa desligada, tudo é escuro fora dos cones.
  // O cone dissolve a névoa: o que ele alcança aparece mesmo coberto.
  const covered = (x: number, y: number) => (c.fog.enabled ? fogged(c.fog, x, y) : !!sight)
  const characters = Object.fromEntries(
    Object.entries(c.characters)
      .filter(([, ch]) => !ch.npc)
      .map(([id, ch]) => [id, ch.owner === pid ? ch : { ...ch, notes: '' }]),
  )
  const tokens = Object.fromEntries(
    Object.entries(c.tokens)
      .filter(([, t]) => t.layer !== 'gm' && (canMove(c, pid, t) || !covered(t.x, t.y) || (!!sight && seenBy(sight, t, c.scene.grid))))
      .map(([id, t]) => {
        const seeBars = t.showBars || canMove(c, pid, t)
        return [id, { ...t, bars: seeBars ? tokenBars(c, t) : HIDDEN_BARS, characterId: t.characterId && characters[t.characterId] ? t.characterId : undefined }]
      }),
  )
  const markers = Object.fromEntries(
    Object.entries(c.markers).filter(([, m]) => {
      if (m.layer === 'gm') return false
      const [x, y] = markerCenter(m)
      return m.owner === pid || !covered(x, y) || (!!sight && pointSeen(sight, x, y))
    }),
  )
  const handouts = Object.fromEntries(Object.entries(c.handouts).filter(([, h]) => h.shown && (h.to.length === 0 || h.to.includes(pid))))
  // iniciativa: quem está na Camada do Mestre não aparece na lista dos jogadores (turno dele: ninguém aceso)
  const activeId = c.initiative.entries[c.initiative.turn]?.id
  const entries = c.initiative.entries.filter((e) => !(e.tokenId && c.tokens[e.tokenId]?.layer === 'gm'))
  const initiative =
    entries.length === c.initiative.entries.length ? c.initiative : { ...c.initiative, entries, turn: entries.findIndex((e) => e.id === activeId) }
  return { ...rest, scenes: NO_SCENES, walls: NO_WALLS, sight, characters, tokens, markers, handouts, initiative, log: c.log.filter((e) => !e.hidden) }
}

/** Imagens e sons que essa versão da campanha usa (o Mestre envia cada um uma vez por jogador). */
export function assetRefs(c: Campaign): Id[] {
  const ids = [
    c.scene.mapAsset,
    c.audio?.track,
    ...Object.values(c.tokens).map((t) => t.asset),
    ...Object.values(c.characters).map((ch) => ch.portrait),
    ...Object.values(c.handouts ?? {}).map((h) => h.image),
  ]
  return ids.filter((x): x is Id => !!x)
}
