// Regras de Tormenta 20 (edição Jogo do Ano: o atributo já é o bônus).
import type { Attr, Campaign, Character, Id, Token } from './types'

export const ATTRS: { key: Attr; name: string; short: string }[] = [
  { key: 'for', name: 'Força', short: 'For' },
  { key: 'des', name: 'Destreza', short: 'Des' },
  { key: 'con', name: 'Constituição', short: 'Con' },
  { key: 'int', name: 'Inteligência', short: 'Int' },
  { key: 'sab', name: 'Sabedoria', short: 'Sab' },
  { key: 'car', name: 'Carisma', short: 'Car' },
]

export const SKILLS: { name: string; attr: Attr }[] = [
  { name: 'Acrobacia', attr: 'des' },
  { name: 'Adestramento', attr: 'car' },
  { name: 'Atletismo', attr: 'for' },
  { name: 'Atuação', attr: 'car' },
  { name: 'Cavalgar', attr: 'des' },
  { name: 'Conhecimento', attr: 'int' },
  { name: 'Cura', attr: 'sab' },
  { name: 'Diplomacia', attr: 'car' },
  { name: 'Enganação', attr: 'car' },
  { name: 'Fortitude', attr: 'con' },
  { name: 'Furtividade', attr: 'des' },
  { name: 'Guerra', attr: 'int' },
  { name: 'Iniciativa', attr: 'des' },
  { name: 'Intimidação', attr: 'car' },
  { name: 'Intuição', attr: 'sab' },
  { name: 'Investigação', attr: 'int' },
  { name: 'Jogatina', attr: 'car' },
  { name: 'Ladinagem', attr: 'des' },
  { name: 'Luta', attr: 'for' },
  { name: 'Misticismo', attr: 'int' },
  { name: 'Nobreza', attr: 'int' },
  { name: 'Ofício', attr: 'int' },
  { name: 'Percepção', attr: 'sab' },
  { name: 'Pilotagem', attr: 'des' },
  { name: 'Pontaria', attr: 'des' },
  { name: 'Reflexos', attr: 'des' },
  { name: 'Religião', attr: 'sab' },
  { name: 'Sobrevivência', attr: 'sab' },
  { name: 'Vontade', attr: 'sab' },
]

export const halfLevel = (c: Character) => Math.floor(c.level / 2)
export const trainingBonus = (level: number) => (level >= 15 ? 6 : level >= 7 ? 4 : 2)
export const defense = (c: Character) => 10 + c.attrs.des + c.defenseBonus

export function skillBonus(c: Character, name: string) {
  const def = SKILLS.find((s) => s.name === name)
  const st = c.skills[name] ?? { trained: false, other: 0 }
  return (def ? c.attrs[def.attr] : 0) + halfLevel(c) + (st.trained ? trainingBonus(c.level) : 0) + st.other
}

export const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

export const uid = (p = '') => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

export function newCharacter(name: string, owner?: Id, npc = false): Character {
  return {
    id: uid('c_'), name, owner, npc, locked: false, level: 1,
    attrs: { for: 0, des: 0, con: 0, int: 0, sab: 0, car: 0 },
    pv: 10, pvMax: 10, pvTemp: 0, pm: 4, pmMax: 4, pmTemp: 0,
    defenseBonus: 0, speed: 9, skills: {},
  }
}

export function newToken(name: string, x: number, y: number, asset?: Id): Token {
  return {
    id: uid('t_'), name, asset, x, y, size: 1, color: '#e0a34a',
    bars: { pv: 10, pvMax: 10, pm: 0, pmMax: 0 }, controlledBy: [], showBars: true,
  }
}

export function newCampaign(name: string): Campaign {
  return {
    v: 1, id: uid('k_'), code: newCode(), name,
    scene: {
      mapScale: 1,
      grid: { type: 'square', size: 70, color: '#cfc6b0', width: 1, opacity: 0.25, show: true, snap: true, meters: 1.5, offsetX: 0, offsetY: 0 },
    },
    tokens: {}, fog: { enabled: false, ops: [] }, characters: {}, players: {}, secrets: {},
    initiative: { entries: [], turn: 0, round: 1 }, log: [],
  }
}

/** PV/PM mostrados no token: os da ficha ligada, senão os do próprio token. */
export function tokenBars(c: Campaign, t: Token) {
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  return ch ? { pv: ch.pv, pvMax: ch.pvMax, pm: ch.pm, pmMax: ch.pmMax } : t.bars
}
