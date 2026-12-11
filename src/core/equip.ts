// Equipamentos: os seis quadrados do corpo. O que está vestido decide armadura, escudo, penalidade e os ataques das armas.
// A ficha continua guardando armorName/armorBonus/shieldBonus/armorPenalty (o resto da mesa lê dali); aqui só se recalcula.
import { newAttack, uid } from './rules'
import type { Attack, Character, EquipSlot, Item, Wear } from './types'

export const EQUIP_SLOTS: { key: EquipSlot; name: string; wear: Wear; hint: string }[] = [
  { key: 'cabeca', name: 'Cabeça', wear: 'cabeca', hint: 'elmo, capuz, coroa' },
  { key: 'peito', name: 'Peito', wear: 'peito', hint: 'armadura, vestes' },
  { key: 'maoD', name: 'Mão principal', wear: 'mao', hint: 'arma, cajado, instrumento' },
  { key: 'maoE', name: 'Mão secundária', wear: 'mao', hint: 'escudo, adaga, tocha, foco' },
  { key: 'pernas', name: 'Pernas', wear: 'pernas', hint: 'calças, grevas' },
  { key: 'pes', name: 'Pés', wear: 'pes', hint: 'botas' },
]

export const WEAR_NAMES: Record<Wear, string> = { cabeca: 'Cabeça', peito: 'Peito', mao: 'Mão', pernas: 'Pernas', pes: 'Pés' }

export const HANDS: EquipSlot[] = ['maoD', 'maoE']

/** Item vestido no quadrado (ou nada, se sumiu da mochila). */
export const worn = (ch: Pick<Character, 'equip' | 'items'>, slot: EquipSlot): Item | undefined => {
  const id = ch.equip?.[slot]
  return id ? ch.items.find((x) => x.id === id) : undefined
}

/** Em qual quadrado o item está vestido. */
export const slotOf = (ch: Pick<Character, 'equip'>, itemId: string): EquipSlot | undefined =>
  (Object.entries(ch.equip ?? {}) as [EquipSlot, string][]).find(([, id]) => id === itemId)?.[0]

/** Escudo: o que está na mão secundária e dá Defesa. */
const isShield = (slot: EquipSlot, x: Item) => slot === 'maoE' && (x.def ?? 0) > 0

/**
 * Recalcula o que depende do que está vestido: armadura (soma das peças do corpo), escudo, penalidade
 * e um ataque para cada arma empunhada. Quadrado com item que saiu da mochila fica vazio.
 */
export function reconcile(ch: Character): Partial<Character> {
  const equip: Partial<Record<EquipSlot, string>> = {}
  for (const s of EQUIP_SLOTS) if (worn(ch, s.key)) equip[s.key] = ch.equip![s.key]
  const on = EQUIP_SLOTS.map((s) => [s.key, worn({ ...ch, equip }, s.key)] as const).filter((p): p is [EquipSlot, Item] => !!p[1])

  const armor = on.filter(([s, x]) => !isShield(s, x) && (x.def ?? 0) > 0)
  const shield = on.find(([s, x]) => isShield(s, x))?.[1]
  const body = ['peito', 'cabeca', 'pernas', 'pes', 'maoD']
  armor.sort((a, b) => body.indexOf(a[0]) - body.indexOf(b[0]))

  // armas nas mãos viram ataques; ataque de arma que saiu da mão some
  const weapons = on.filter(([s, x]) => HANDS.includes(s) && !!x.damage?.trim()).map(([, x]) => x)
  const kept = ch.attacks.filter((a) => !a.itemId || weapons.some((w) => w.id === a.itemId))
  const attacks: Attack[] = kept.map((a) => {
    const w = a.itemId && weapons.find((x) => x.id === a.itemId)
    return w ? { ...a, name: w.name, damage: w.damage!.trim() } : a
  })
  for (const w of weapons) if (!attacks.some((a) => a.itemId === w.id)) attacks.push({ ...newAttack(), id: uid('at_'), name: w.name, damage: w.damage!.trim(), itemId: w.id })

  return {
    equip,
    armorName: armor.map(([, x]) => x.name).join(', ') || undefined,
    armorBonus: armor.reduce((n, [, x]) => n + (x.def ?? 0), 0),
    shieldName: shield?.name,
    shieldBonus: shield?.def ?? 0,
    armorPenalty: on.reduce((n, [, x]) => n + Math.abs(x.penalty ?? 0), 0),
    attacks,
  }
}

/**
 * Primeira vez no painel: armadura e escudo digitados à mão viram itens da mochila, já vestidos.
 * Assim nada do que o jogador escreveu se perde.
 */
function adoptLegacy(ch: Character): Character {
  if (ch.equip) return ch
  const items = [...ch.items]
  const equip: Partial<Record<EquipSlot, string>> = {}
  if (ch.armorName?.trim() || ch.armorBonus) {
    const it: Item = { id: uid('it_'), name: ch.armorName?.trim() || 'Armadura', qty: 1, slots: 2, notes: '', wear: 'peito', def: ch.armorBonus ?? 0, penalty: ch.armorPenalty ?? 0 }
    items.push(it)
    equip.peito = it.id
  }
  if (ch.shieldName?.trim() || ch.shieldBonus) {
    const it: Item = { id: uid('it_'), name: ch.shieldName?.trim() || 'Escudo', qty: 1, slots: 1, notes: '', wear: 'mao', def: ch.shieldBonus ?? 0 }
    items.push(it)
    equip.maoE = it.id
  }
  return { ...ch, items, equip }
}

/** Veste (ou tira, com itemId vazio) um item num quadrado. Devolve o patch da ficha. */
export function equipPatch(ch: Character, slot: EquipSlot, itemId?: string): Partial<Character> {
  const base = adoptLegacy(ch)
  const equip = { ...base.equip }
  for (const k of Object.keys(equip) as EquipSlot[]) if (itemId && equip[k] === itemId) delete equip[k] // um item, um lugar
  if (itemId) equip[slot] = itemId
  else delete equip[slot]
  const s = EQUIP_SLOTS.find((x) => x.key === slot)!
  // item sem lugar definido passa a ter o lugar onde foi vestido
  const items = base.items.map((x) => (x.id === itemId && !x.wear ? { ...x, wear: s.wear } : x))
  const next = { ...base, items, equip }
  return { items, ...reconcile(next) }
}

/** Mochila mudou (item apagado, Defesa trocada): refaz o que depende do que está vestido. */
export function itemsPatch(ch: Character, items: Item[]): Partial<Character> {
  return ch.equip ? { items, ...reconcile({ ...ch, items }) } : { items }
}

/** Itens que servem no quadrado: os feitos para ele primeiro, depois os sem lugar definido. */
export function fits(ch: Character, slot: EquipSlot): { fit: Item[]; other: Item[] } {
  const wear = EQUIP_SLOTS.find((s) => s.key === slot)!.wear
  return {
    fit: ch.items.filter((x) => x.wear === wear),
    other: ch.items.filter((x) => !x.wear),
  }
}

/** Uma linha curta com o que a peça dá. */
export function itemStats(x: Item): string {
  return [
    x.def ? `Defesa +${x.def}` : '',
    x.penalty ? `penalidade −${Math.abs(x.penalty)}` : '',
    x.damage ? `dano ${x.damage}` : '',
  ].filter(Boolean).join(' · ')
}
