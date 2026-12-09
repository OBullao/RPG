// Uma única função muda a campanha (reduce). O Mestre aplica as próprias ações direto
// e só aplica as dos jogadores se allowed() deixar. viewFor() corta o que cada jogador não pode ver.
import { tokenBars } from './rules'
import type { Action, Campaign, Character, Id, Token } from './types'

export const GM = 'gm'
const LOG_MAX = 400 // passou disso, corta para os 300 mais novos (de uma vez, para o diff não reenviar tudo a cada mensagem)

/** O que o jogador pode mudar numa ficha travada. */
export const FREE_KEYS: (keyof Character)[] = ['pv', 'pvTemp', 'pm', 'pmTemp']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const onlyKeys = (o: object, keys: string[]) => Object.keys(o).every((k) => keys.includes(k))
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

export const canMove = (c: Campaign, pid: Id, t: Token) =>
  pid === GM || t.controlledBy.includes(pid) || (!!t.characterId && c.characters[t.characterId]?.owner === pid)

export const canEditChar = (ch: Character, pid: Id, key: keyof Character) =>
  pid === GM || (ch.owner === pid && (!ch.locked || FREE_KEYS.includes(key)))

export function allowed(c: Campaign, pid: Id, a: Action): boolean {
  if (pid === GM) return true
  if (!isObj(a) || typeof a.type !== 'string') return false
  switch (a.type) {
    case 'token/patch': {
      const t = c.tokens[a.id]
      return !!t && isObj(a.patch) && canMove(c, pid, t) && onlyKeys(a.patch, ['x', 'y']) && isNum(a.patch.x) && isNum(a.patch.y)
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
  }
}

const HIDDEN_BARS = { pv: 0, pvMax: 0, pm: 0, pmMax: 0 }

export function viewFor(c: Campaign, pid: Id): Campaign {
  if (pid === GM) return c
  const { secrets: _secrets, ...rest } = c
  const characters = Object.fromEntries(Object.entries(c.characters).filter(([, ch]) => !ch.npc))
  const tokens = Object.fromEntries(
    Object.entries(c.tokens).map(([id, t]) => {
      const seeBars = t.showBars || canMove(c, pid, t)
      return [id, { ...t, bars: seeBars ? tokenBars(c, t) : HIDDEN_BARS, characterId: t.characterId && characters[t.characterId] ? t.characterId : undefined }]
    }),
  )
  return { ...rest, characters, tokens, log: c.log.filter((e) => !e.hidden) }
}

/** Imagens que essa versão da campanha usa (o Mestre envia cada uma uma vez por jogador). */
export function assetRefs(c: Campaign): Id[] {
  const ids = [c.scene.mapAsset, ...Object.values(c.tokens).map((t) => t.asset), ...Object.values(c.characters).map((ch) => ch.portrait)]
  return ids.filter((x): x is Id => !!x)
}
