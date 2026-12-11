// Economia de ações de Tormenta 20 no turno: uma ação padrão, uma de movimento e uma reação; ações livres à vontade.
// A padrão pode virar um segundo movimento; a ação completa gasta padrão e movimento juntas.
import type { Campaign, Character, Exec, Id, TurnState } from './types'
export type { Exec, TurnState }


export const EXEC: Record<Exec, { name: string; short: string }> = {
  padrao: { name: 'Padrão', short: 'P' },
  movimento: { name: 'Movimento', short: 'M' },
  completa: { name: 'Completa', short: 'C' },
  reacao: { name: 'Reação', short: 'R' },
  livre: { name: 'Livre', short: 'L' },
}
export const EXECS = Object.keys(EXEC) as Exec[]

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Execução escrita na ficha ("Padrão", "movimento", "Reação"…) vira o tipo de ação. */
export function execOf(v: string | undefined, fallback: Exec = 'padrao'): Exec {
  if (!v) return fallback
  if ((EXECS as string[]).includes(v)) return v as Exec
  const t = plain(v)
  if (t.startsWith('mov')) return 'movimento'
  if (t.startsWith('complet')) return 'completa'
  if (t.startsWith('rea')) return 'reacao'
  if (t.startsWith('livre')) return 'livre'
  if (t.startsWith('padr')) return 'padrao'
  return fallback
}

export const movesMax = (t: TurnState = {}) => (t.conv ? 2 : 1)
export const movesLeft = (t: TurnState = {}) => movesMax(t) - (t.move ?? 0)

/** Gasta a ação; null se não há mais dela neste turno. */
export function spend(t: TurnState = {}, e: Exec): TurnState | null {
  switch (e) {
    case 'padrao':
      return t.std ? null : { ...t, std: true }
    case 'movimento':
      return movesLeft(t) > 0 ? { ...t, move: (t.move ?? 0) + 1 } : null
    case 'completa':
      return !t.std && !t.conv && (t.move ?? 0) === 0 ? { ...t, std: true, move: 1 } : null
    case 'reacao':
      return t.react ? null : { ...t, react: true }
    case 'livre':
      return t
  }
}

export const canSpend = (t: TurnState | undefined, e: Exec) => spend(t, e) !== null

/** Trocar a ação padrão por um segundo movimento. */
export const convert = (t: TurnState = {}): TurnState | null => (t.std ? null : { ...t, std: true, conv: true })

/** O personagem está em combate: tem token na ordem de iniciativa. */
export function inCombat(c: Campaign, charId: Id): boolean {
  const ids = new Set(c.initiative.entries.map((e) => e.tokenId).filter(Boolean))
  return Object.values(c.tokens).some((t) => t.characterId === charId && ids.has(t.id))
}

/** Na vez do token, a ficha ligada a ele recupera todas as ações. */
export function refreshTurn(c: Campaign, tokenId: Id): Campaign {
  const id = c.tokens[tokenId]?.characterId
  const ch: Character | undefined = id ? c.characters[id] : undefined
  if (!ch?.turn) return c
  return { ...c, characters: { ...c.characters, [ch.id]: { ...ch, turn: undefined } } }
}

/** Ações gerais de combate, com o custo do livro. */
export const GENERAL: { id: string; name: string; exec: Exec; text: string }[] = [
  { id: 'mover', name: 'Mover', exec: 'movimento', text: 'se move' },
  { id: 'investida', name: 'Investida', exec: 'completa', text: 'faz uma investida' },
  { id: 'corrida', name: 'Corrida', exec: 'completa', text: 'corre' },
  { id: 'levantar', name: 'Levantar-se', exec: 'movimento', text: 'se levanta' },
  { id: 'sacar', name: 'Sacar ou guardar', exec: 'movimento', text: 'saca ou guarda um item' },
  { id: 'mirar', name: 'Mirar', exec: 'movimento', text: 'mira' },
  { id: 'porta', name: 'Abrir porta', exec: 'movimento', text: 'abre uma porta' },
  { id: 'falar', name: 'Falar', exec: 'livre', text: 'fala' },
  { id: 'largar', name: 'Largar item', exec: 'livre', text: 'larga um item' },
]
