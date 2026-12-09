// Uma única função muda a campanha (reduce). O Mestre aplica as próprias ações direto
// e só aplica as dos jogadores se allowed() deixar. viewFor() corta o que cada jogador não pode ver.
import { fogged } from './fog'
import { CONDITIONS, MARKERS, tokenBars } from './rules'
import type { Action, Campaign, Character, Id, Marker, Token } from './types'

export const GM = 'gm'
const LOG_MAX = 400 // passou disso, corta para os 300 mais novos (de uma vez, para o diff não reenviar tudo a cada mensagem)

/** O que o jogador pode mudar numa ficha travada. */
export const FREE_KEYS: (keyof Character)[] = ['pv', 'pvTemp', 'pm', 'pmTemp', 'items', 'money', 'notes']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const onlyKeys = (o: object, keys: string[]) => Object.keys(o).every((k) => keys.includes(k))
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const CONDITION_NAMES = new Set(CONDITIONS.map((x) => x.name))

export const canMove = (c: Campaign, pid: Id, t: Token) =>
  pid === GM || t.controlledBy.includes(pid) || (!!t.characterId && c.characters[t.characterId]?.owner === pid)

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
  switch (a.type) {
    case 'token/patch': {
      const t = c.tokens[a.id]
      if (!t || t.layer === 'gm' || !isObj(a.patch) || !canMove(c, pid, t) || !onlyKeys(a.patch, ['x', 'y', 'conditions'])) return false
      if ('x' in a.patch || 'y' in a.patch) if (!isNum(a.patch.x) || !isNum(a.patch.y)) return false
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

export function reduce(c: Campaign, a: Action): Campaign {
  switch (a.type) {
    case 'campaign/patch':
      return { ...c, ...a.patch }
    case 'scene/patch':
      return { ...c, scene: { ...c.scene, ...a.patch } }
    case 'token/upsert':
      return { ...c, tokens: { ...c.tokens, [a.token.id]: a.token } }
    case 'token/patch': {
      const t = c.tokens[a.id]
      return t ? { ...c, tokens: { ...c.tokens, [a.id]: { ...t, ...a.patch } } } : c
    }
    case 'token/remove': {
      const entries = c.initiative.entries.map((e) => (e.tokenId === a.id ? { ...e, tokenId: undefined } : e))
      return { ...c, tokens: without(c.tokens, a.id), initiative: { ...c.initiative, entries } }
    }
    case 'marker/upsert':
      return { ...c, markers: { ...c.markers, [a.marker.id]: a.marker } }
    case 'marker/remove':
      return { ...c, markers: without(c.markers, a.id) }
    case 'fog/op':
      return { ...c, fog: { ...c.fog, ops: [...c.fog.ops, a.op] } }
    case 'fog/set':
      return { ...c, fog: a.fog }
    case 'char/upsert':
      return { ...c, characters: { ...c.characters, [a.char.id]: a.char } }
    case 'char/patch': {
      const ch = c.characters[a.id]
      return ch ? { ...c, characters: { ...c.characters, [a.id]: { ...ch, ...a.patch } } } : c
    }
    case 'char/remove': {
      const tokens = Object.fromEntries(
        Object.entries(c.tokens).map(([id, t]) => [id, t.characterId === a.id ? { ...t, characterId: undefined } : t]),
      )
      return { ...c, characters: without(c.characters, a.id), tokens }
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
  }
}

const HIDDEN_BARS = { pv: 0, pvMax: 0, pm: 0, pmMax: 0 }

/** Centro de um marcador (para saber se está sob a névoa). */
const markerCenter = (m: Marker) => (m.shape === 'circle' ? [m.points[0], m.points[1]] : [(m.points[0] + m.points[2]) / 2, (m.points[1] + m.points[3]) / 2])

export function viewFor(c: Campaign, pid: Id): Campaign {
  if (pid === GM) return c
  const { secrets: _secrets, gmNotes: _notes, ...rest } = c
  const characters = Object.fromEntries(
    Object.entries(c.characters)
      .filter(([, ch]) => !ch.npc)
      .map(([id, ch]) => [id, ch.owner === pid ? ch : { ...ch, notes: '' }]),
  )
  const tokens = Object.fromEntries(
    Object.entries(c.tokens)
      .filter(([, t]) => t.layer !== 'gm' && (canMove(c, pid, t) || !fogged(c.fog, t.x, t.y)))
      .map(([id, t]) => {
        const seeBars = t.showBars || canMove(c, pid, t)
        return [id, { ...t, bars: seeBars ? tokenBars(c, t) : HIDDEN_BARS, characterId: t.characterId && characters[t.characterId] ? t.characterId : undefined }]
      }),
  )
  const markers = Object.fromEntries(
    Object.entries(c.markers).filter(([, m]) => m.layer !== 'gm' && (m.owner === pid || !fogged(c.fog, ...(markerCenter(m) as [number, number])))),
  )
  const handouts = Object.fromEntries(Object.entries(c.handouts).filter(([, h]) => h.shown && (h.to.length === 0 || h.to.includes(pid))))
  // iniciativa: quem está na Camada do Mestre não aparece na lista dos jogadores (turno dele: ninguém aceso)
  const activeId = c.initiative.entries[c.initiative.turn]?.id
  const entries = c.initiative.entries.filter((e) => !(e.tokenId && c.tokens[e.tokenId]?.layer === 'gm'))
  const initiative =
    entries.length === c.initiative.entries.length ? c.initiative : { ...c.initiative, entries, turn: entries.findIndex((e) => e.id === activeId) }
  return { ...rest, characters, tokens, markers, handouts, initiative, log: c.log.filter((e) => !e.hidden) }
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
