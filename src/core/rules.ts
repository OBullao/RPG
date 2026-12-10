// Regras de Tormenta 20 (edição Jogo do Ano: o atributo já é o bônus).
import type { Attack, Attr, Audio, Campaign, Character, Grid, Id, Item, MarkerKind, Perms, Power, SceneData, Spell, Threat, Token } from './types'

export const ATTRS: { key: Attr; name: string; short: string }[] = [
  { key: 'for', name: 'Força', short: 'For' },
  { key: 'des', name: 'Destreza', short: 'Des' },
  { key: 'con', name: 'Constituição', short: 'Con' },
  { key: 'int', name: 'Inteligência', short: 'Int' },
  { key: 'sab', name: 'Sabedoria', short: 'Sab' },
  { key: 'car', name: 'Carisma', short: 'Car' },
]

/** Perícias. trainedOnly: só pode usar treinado. armor: sofre penalidade de armadura. */
export const SKILLS: { name: string; attr: Attr; trainedOnly?: boolean; armor?: boolean }[] = [
  { name: 'Acrobacia', attr: 'des', armor: true },
  { name: 'Adestramento', attr: 'car', trainedOnly: true },
  { name: 'Atletismo', attr: 'for' },
  { name: 'Atuação', attr: 'car' },
  { name: 'Cavalgar', attr: 'des' },
  { name: 'Conhecimento', attr: 'int', trainedOnly: true },
  { name: 'Cura', attr: 'sab' },
  { name: 'Diplomacia', attr: 'car' },
  { name: 'Enganação', attr: 'car' },
  { name: 'Fortitude', attr: 'con' },
  { name: 'Furtividade', attr: 'des', armor: true },
  { name: 'Guerra', attr: 'int', trainedOnly: true },
  { name: 'Iniciativa', attr: 'des' },
  { name: 'Intimidação', attr: 'car' },
  { name: 'Intuição', attr: 'sab' },
  { name: 'Investigação', attr: 'int' },
  { name: 'Jogatina', attr: 'car', trainedOnly: true },
  { name: 'Ladinagem', attr: 'des', trainedOnly: true, armor: true },
  { name: 'Luta', attr: 'for' },
  { name: 'Misticismo', attr: 'int', trainedOnly: true },
  { name: 'Nobreza', attr: 'int', trainedOnly: true },
  { name: 'Ofício', attr: 'int', trainedOnly: true },
  { name: 'Percepção', attr: 'sab' },
  { name: 'Pilotagem', attr: 'des', trainedOnly: true },
  { name: 'Pontaria', attr: 'des' },
  { name: 'Reflexos', attr: 'des' },
  { name: 'Religião', attr: 'sab', trainedOnly: true },
  { name: 'Sobrevivência', attr: 'sab' },
  { name: 'Vontade', attr: 'sab' },
]

export const halfLevel = (c: Character) => Math.floor(c.level / 2)
export const trainingBonus = (level: number) => (level >= 15 ? 6 : level >= 7 ? 4 : 2)
export const defense = (c: Character) => 10 + c.attrs.des + (c.armorBonus ?? 0) + (c.shieldBonus ?? 0) + c.defenseBonus

/** CD para resistir às magias e habilidades: 10 + metade do nível + atributo-chave. */
export const spellDC = (c: Character) => 10 + halfLevel(c) + c.attrs[c.spellAttr ?? 'int']

export const SIZES = ['Minúsculo', 'Pequeno', 'Médio', 'Grande', 'Enorme', 'Colossal']
/** Tabela 1-21: quadrados que ocupa no mapa (1,5 m cada) e modificadores de Furtividade e de manobras. */
export const SIZE_RULES: Record<string, { squares: number; stealth: number; maneuver: number }> = {
  Minúsculo: { squares: 1, stealth: 5, maneuver: -5 },
  Pequeno: { squares: 1, stealth: 2, maneuver: -2 },
  Médio: { squares: 1, stealth: 0, maneuver: 0 },
  Grande: { squares: 2, stealth: -2, maneuver: 2 },
  Enorme: { squares: 3, stealth: -5, maneuver: 5 },
  Colossal: { squares: 6, stealth: -10, maneuver: 10 },
}
export const sizeRule = (c: Pick<Character, 'size'>) => SIZE_RULES[c.size ?? 'Médio'] ?? SIZE_RULES.Médio

/**
 * Classes (Tabela 1-3 do livro básico): PV no 1º nível (+Con), PM por nível, perícias treinadas.
 * pv: PV por nível seguinte (+Con), a conferir no livro. attr: atributo de magia sugerido.
 * skills: perícias fixas da classe; choice: a escolher entre duas; more: quantas mais o jogador escolhe (+Int, se positiva).
 */
export const CLASSES: Record<string, { pv1: number; pv: number; pm: number; attr?: Attr; skills: string[]; choice?: string[]; more: number }> = {
  Arcanista: { pv1: 8, pv: 2, pm: 6, attr: 'int', skills: ['Misticismo', 'Vontade'], more: 2 },
  Bárbaro: { pv1: 24, pv: 6, pm: 3, skills: ['Fortitude', 'Luta'], more: 4 },
  Bardo: { pv1: 12, pv: 3, pm: 4, attr: 'car', skills: ['Atuação', 'Reflexos'], more: 6 },
  Bucaneiro: { pv1: 16, pv: 4, pm: 3, skills: ['Reflexos'], choice: ['Luta', 'Pontaria'], more: 4 },
  Caçador: { pv1: 16, pv: 4, pm: 4, skills: ['Sobrevivência'], choice: ['Luta', 'Pontaria'], more: 4 },
  Cavaleiro: { pv1: 20, pv: 5, pm: 3, skills: ['Fortitude', 'Luta'], more: 2 },
  Clérigo: { pv1: 16, pv: 4, pm: 5, attr: 'sab', skills: ['Religião', 'Vontade'], more: 2 },
  Druida: { pv1: 16, pv: 4, pm: 4, attr: 'sab', skills: ['Sobrevivência', 'Vontade'], more: 4 },
  Guerreiro: { pv1: 20, pv: 5, pm: 3, skills: ['Fortitude'], choice: ['Luta', 'Pontaria'], more: 2 },
  Inventor: { pv1: 12, pv: 3, pm: 4, attr: 'int', skills: ['Ofício', 'Vontade'], more: 4 },
  Ladino: { pv1: 12, pv: 3, pm: 4, skills: ['Ladinagem', 'Reflexos'], more: 8 },
  Lutador: { pv1: 20, pv: 5, pm: 3, skills: ['Fortitude', 'Luta'], more: 4 },
  Nobre: { pv1: 16, pv: 4, pm: 4, skills: ['Vontade'], choice: ['Diplomacia', 'Intimidação'], more: 4 },
  Paladino: { pv1: 20, pv: 5, pm: 3, skills: ['Luta', 'Vontade'], more: 2 },
}

/**
 * O que cada classe ganha em cada nível (Tabelas 1-5 a 1-18 do livro básico): só os nomes das habilidades.
 * Níveis sem destaque dão um "Poder de <classe>". Tabelas 1-15 a 1-18: Ladino, Lutador, Nobre e Paladino.
 */
const table = (cls: string, levels: Record<number, string>) => Array.from({ length: 20 }, (_, i) => levels[i + 1] ?? `Poder de ${cls}`)
export const CLASS_TABLE: Record<string, string[]> = {
  Arcanista: table("arcanista", { 1: "Caminho do arcanista, magias (1º círculo)", 5: "Magias (2º círculo), poder de arcanista", 9: "Magias (3º círculo), poder de arcanista", 13: "Magias (4º círculo), poder de arcanista", 17: "Magias (5º círculo), poder de arcanista", 20: "Alta arcana, poder de arcanista" }),
  Bárbaro: table("bárbaro", { 1: "Fúria +2", 3: "Instinto selvagem +1, poder de bárbaro", 5: "Poder de bárbaro, redução de dano 2", 6: "Fúria +3, poder de bárbaro", 8: "Poder de bárbaro, redução de dano 4", 9: "Instinto selvagem +2, poder de bárbaro", 11: "Fúria +4, poder de bárbaro, redução de dano 6", 14: "Poder de bárbaro, redução de dano 8", 15: "Instinto selvagem +3, poder de bárbaro", 16: "Fúria +5, poder de bárbaro", 17: "Poder de bárbaro, redução de dano 10", 20: "Fúria titânica, poder de bárbaro" }),
  Bardo: table("bardo", { 1: "Inspiração +1, magias (1º círculo)", 2: "Poder de bardo, eclético", 5: "Inspiração +2, poder de bardo", 6: "Magias (2º círculo), poder de bardo", 9: "Inspiração +3, poder de bardo", 10: "Magias (3º círculo), poder de bardo", 13: "Inspiração +4, poder de bardo", 14: "Magias (4º círculo), poder de bardo", 17: "Inspiração +5, poder de bardo", 20: "Artista completo, poder de bardo" }),
  Bucaneiro: table("bucaneiro", { 1: "Audácia, insolência", 2: "Evasão, poder de bucaneiro", 3: "Esquiva sagaz +1, poder de bucaneiro", 5: "Panache, poder de bucaneiro", 7: "Esquiva sagaz +2, poder de bucaneiro", 10: "Evasão aprimorada, poder de bucaneiro", 11: "Esquiva sagaz +3, poder de bucaneiro", 15: "Esquiva sagaz +4, poder de bucaneiro", 19: "Esquiva sagaz +5, poder de bucaneiro", 20: "Poder de bucaneiro, sorte de Nimb" }),
  Caçador: table("caçador", { 1: "Marca da presa +1d4, rastreador", 3: "Explorador, poder de caçador", 5: "Caminho do explorador, marca da presa +1d8, poder de caçador", 7: "Explorador, poder de caçador", 9: "Marca da presa +1d12, poder de caçador", 11: "Explorador, poder de caçador", 13: "Marca da presa +2d8, poder de caçador", 15: "Explorador, poder de caçador", 17: "Marca da presa +2d10, poder de caçador", 19: "Explorador, poder de caçador", 20: "Mestre caçador, poder de caçador" }),
  Cavaleiro: table("cavaleiro", { 1: "Baluarte +2, código de honra", 2: "Duelo +2, poder de cavaleiro", 5: "Caminho do cavaleiro, baluarte +4, poder de cavaleiro", 7: "Baluarte (aliados adjacentes), duelo +3, poder de cavaleiro", 9: "Baluarte +6, poder de cavaleiro", 11: "Poder de cavaleiro, resoluto", 12: "Duelo +4, poder de cavaleiro", 13: "Baluarte +8, poder de cavaleiro", 15: "Baluarte (aliados em alcance curto), poder de cavaleiro", 17: "Baluarte +10, duelo +5, poder de cavaleiro", 20: "Bravura final, poder de cavaleiro" }),
  Clérigo: table("clérigo", { 1: "Devoto, magias (1º círculo)", 5: "Magias (2º círculo), poder de clérigo", 9: "Magias (3º círculo), poder de clérigo", 13: "Magias (4º círculo), poder de clérigo", 17: "Magias (5º círculo), poder de clérigo", 20: "Mão da divindade, poder de clérigo" }),
  Druida: table("druida", { 1: "Devoto, empatia selvagem, magias (1º círculo)", 2: "Caminho dos ermos, poder de druida", 6: "Magias (2º círculo), poder de druida", 10: "Magias (3º círculo), poder de druida", 14: "Magias (4º círculo), poder de druida", 20: "Força da natureza, poder de druida" }),
  Guerreiro: table("guerreiro", { 1: "Ataque especial +4", 3: "Durão, poder de guerreiro", 5: "Ataque especial +8, poder de guerreiro", 6: "Ataque extra, poder de guerreiro", 9: "Ataque especial +12, poder de guerreiro", 13: "Ataque especial +16, poder de guerreiro", 17: "Ataque especial +20, poder de guerreiro", 20: "Campeão, poder de guerreiro" }),
  Inventor: table("inventor", { 1: "Engenhosidade, protótipo", 2: "Fabricar item superior (1 melhoria), poder de inventor", 3: "Comerciante, poder de inventor", 5: "Fabricar item superior (2 melhorias), poder de inventor", 7: "Encontrar fraqueza, poder de inventor", 8: "Fabricar item superior (3 melhorias), poder de inventor", 9: "Fabricar item mágico (menor), poder de inventor", 10: "Olho do dragão, poder de inventor", 11: "Fabricar item superior (4 melhorias), poder de inventor", 13: "Fabricar item mágico (médio), poder de inventor", 17: "Fabricar item mágico (maior), poder de inventor", 20: "Obra-prima, poder de inventor" }),
  Ladino: table("ladino", { 1: "Ataque furtivo +1d6, especialista", 2: "Evasão, poder de ladino", 3: "Ataque furtivo +2d6, poder de ladino", 4: "Esquiva sobrenatural, poder de ladino", 5: "Ataque furtivo +3d6, poder de ladino", 7: "Ataque furtivo +4d6, poder de ladino", 8: "Olhos nas costas, poder de ladino", 9: "Ataque furtivo +5d6, poder de ladino", 10: "Evasão aprimorada, poder de ladino", 11: "Ataque furtivo +6d6, poder de ladino", 13: "Ataque furtivo +7d6, poder de ladino", 15: "Ataque furtivo +8d6, poder de ladino", 17: "Ataque furtivo +9d6, poder de ladino", 19: "Ataque furtivo +10d6, poder de ladino", 20: "A pessoa certa para o trabalho, poder de ladino" }),
  Lutador: table("lutador", { 1: "Briga (1d6), golpe relâmpago", 3: "Casca grossa (Con), poder de lutador", 5: "Briga (1d8), golpe cruel, poder de lutador", 7: "Casca grossa (Con+1), poder de lutador", 9: "Briga (1d10), golpe violento, poder de lutador", 11: "Casca grossa (Con+2), poder de lutador", 13: "Briga (2d6), poder de lutador", 15: "Casca grossa (Con+3), poder de lutador", 17: "Briga (2d8), poder de lutador", 19: "Casca grossa (Con+4), poder de lutador", 20: "Dono da rua (2d10), poder de lutador" }),
  Nobre: table("nobre", { 1: "Autoconfiança, espólio, orgulho", 2: "Palavras afiadas (2d6), poder de nobre", 3: "Poder de nobre, riqueza", 4: "Gritar ordens, poder de nobre", 5: "Poder de nobre, presença aristocrática", 6: "Palavras afiadas (4d6), poder de nobre", 10: "Palavras afiadas (6d6), poder de nobre", 14: "Palavras afiadas (8d6), poder de nobre", 18: "Palavras afiadas (10d6), poder de nobre", 20: "Realeza, poder de nobre" }),
  Paladino: table("paladino", { 1: "Abençoado, código do herói, golpe divino (+1d8)", 2: "Cura pelas mãos (1d8+1 PV), poder de paladino", 3: "Aura sagrada, poder de paladino", 5: "Bênção da justiça, golpe divino (+2d8), poder de paladino", 6: "Cura pelas mãos (2d8+2 PV), poder de paladino", 9: "Golpe divino (+3d8), poder de paladino", 10: "Cura pelas mãos (3d8+3 PV), poder de paladino", 13: "Golpe divino (+4d8), poder de paladino", 14: "Cura pelas mãos (4d8+4 PV), poder de paladino", 17: "Golpe divino (+5d8), poder de paladino", 18: "Cura pelas mãos (5d8+5 PV), poder de paladino", 20: "Poder de paladino, vingador sagrado" }),
}

/**
 * Raças (Tabela 1-2 do livro básico). mods: o que a raça soma sempre.
 * choose: raças em que o jogador escolhe atributos diferentes para +1 (except: o que não pode).
 */
export const RACES: { name: string; mods: Partial<Record<Attr, number>>; choose?: { count: number; except?: Attr } }[] = [
  { name: 'Humano', mods: {}, choose: { count: 3 } },
  { name: 'Anão', mods: { con: 2, sab: 1, des: -1 } },
  { name: 'Dahllan', mods: { sab: 2, des: 1, int: -1 } },
  { name: 'Elfo', mods: { int: 2, des: 1, con: -1 } },
  { name: 'Goblin', mods: { des: 2, int: 1, car: -1 } },
  { name: 'Lefou', mods: { car: -1 }, choose: { count: 3, except: 'car' } },
  { name: 'Minotauro', mods: { for: 2, con: 1, sab: -1 } },
  { name: 'Qareen', mods: { car: 2, int: 1, sab: -1 } },
  { name: 'Golem', mods: { for: 2, con: 1, car: -1 } },
  { name: 'Hynne', mods: { des: 2, car: 1, for: -1 } },
  { name: 'Kliren', mods: { int: 2, car: 1, for: -1 } },
  { name: 'Medusa', mods: { des: 2, car: 1 } },
  { name: 'Osteon', mods: { con: -1 }, choose: { count: 3, except: 'con' } },
  { name: 'Sereia/Tritão', mods: {}, choose: { count: 3 } },
  { name: 'Sílfide', mods: { car: 2, des: 1, for: -2 } },
  { name: 'Suraggel (aggelus)', mods: { sab: 2, car: 1 } },
  { name: 'Suraggel (sulfure)', mods: { des: 2, int: 1 } },
  { name: 'Trog', mods: { con: 2, for: 1, int: -1 } },
]

/** Texto curto dos modificadores: "Con +2, Sab +1, Des −1". */
export const modsText = (m: Partial<Record<Attr, number>>) =>
  ATTRS.filter((a) => m[a.key])
    .sort((a, b) => m[b.key]! - m[a.key]!) // como no livro: bônus maiores primeiro
    .map((a) => `${a.short} ${m[a.key]! > 0 ? '+' : '−'}${Math.abs(m[a.key]!)}`)
    .join(', ')

/** XP para chegar ao nível n: 0, 1.000, 3.000, 6.000, 10.000... (1.000 × n(n−1)/2), até o 20º. */
export const xpForLevel = (n: number) => (1000 * n * (n - 1)) / 2
export function levelForXp(xp: number) {
  let n = 1
  while (n < 20 && xp >= xpForLevel(n + 1)) n++
  return n
}

/** PV e PM máximos pela classe (null se a classe não é do livro: aí são digitados à mão). */
export function classMax(c: Character) {
  const k = CLASSES[c.className ?? '']
  if (!k) return null
  const con = c.attrs.con
  return { pvMax: Math.max(1, k.pv1 + con + (c.level - 1) * (k.pv + con) + (c.pvBonus ?? 0)), pmMax: Math.max(0, k.pm * c.level + (c.pmBonus ?? 0)) }
}

/** Contas automáticas de uma mudança na ficha: XP define o nível; classe, nível, Con e bônus definem PV/PM máximos. */
export function withAuto(c: Character, p: Partial<Character>): Partial<Character> {
  const out = { ...p }
  if (typeof p.xp === 'number') {
    const level = levelForXp(p.xp)
    if (level !== c.level) {
      out.level = level
      out.pendingLevelUp = level > c.level ? { from: c.pendingLevelUp?.from ?? c.level, to: level } : undefined
    }
  }
  const k = typeof p.className === 'string' && p.className !== c.className ? CLASSES[p.className] : undefined
  if (k?.attr && !c.spellAttr && !p.spellAttr) out.spellAttr = k.attr
  if (k) {
    // classe nova: marca as perícias fixas dela (nunca desmarca nada) e lembra o que falta escolher
    const skills = { ...c.skills, ...p.skills }
    for (const s of k.skills) skills[s] = { other: skills[s]?.other ?? 0, trained: true }
    out.skills = skills
    out.classChoice = true
  }
  if (typeof p.race === 'string' && p.race !== c.race) {
    // troca de raça: desfaz o que a anterior somou e aplica a nova
    const def = RACES.find((r) => r.name === p.race)
    const old = c.raceApplied ?? {}
    const attrs = { ...c.attrs, ...p.attrs }
    for (const a of ATTRS) attrs[a.key] = attrs[a.key] - (old[a.key] ?? 0) + (def?.mods[a.key] ?? 0)
    out.attrs = attrs
    out.raceApplied = { ...def?.mods }
    out.raceChoice = def?.choose ? true : undefined
  }
  // troca de origem: desfaz os benefícios da anterior e pede a escolha da nova
  if (typeof p.origin === 'string' && p.origin !== c.origin) Object.assign(out, changeOrigin(c, p.origin))
  const m = classMax({ ...c, ...out })
  if (m && ['xp', 'level', 'attrs', 'className', 'pvBonus', 'pmBonus', 'race'].some((key) => key in p)) {
    Object.assign(out, m)
    // mudou classe, atributo ou bônus (não o nível): quem estava cheio continua cheio
    if (!('xp' in p) && !('level' in p)) {
      if (c.pv === c.pvMax && !('pv' in p)) out.pv = m.pvMax
      if (c.pm === c.pmMax && !('pm' in p)) out.pm = m.pmMax
    }
  }
  return out
}

/** O que se ganha subindo do nível from para o to (PV e PM já com a Constituição). */
export function levelGains(c: Character, from: number, to: number) {
  const k = CLASSES[c.className ?? '']
  const n = Math.max(0, to - from)
  return { pv: k ? n * (k.pv + c.attrs.con) : 0, pm: k ? n * k.pm : 0, known: !!k }
}

export function skillBonus(c: Character, name: string) {
  const def = SKILLS.find((s) => s.name === name)
  const st = c.skills[name] ?? { trained: false, other: 0 }
  return (def ? c.attrs[def.attr] : 0) + halfLevel(c) + (st.trained ? trainingBonus(c.level) : 0) + st.other - (def?.armor ? c.armorPenalty ?? 0 : 0) + (name === 'Furtividade' ? sizeRule(c).stealth : 0)
}

/** Perícia "somente treinada" sem treino não pode ser usada. */
export const skillUsable = (c: Character, name: string) => !SKILLS.find((s) => s.name === name)?.trainedOnly || !!c.skills[name]?.trained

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
    attacks: [], powers: [], spells: [], items: [], money: 0, notes: '', visionRange: 18, darkvision: false,
  }
}

export function newToken(name: string, x: number, y: number, asset?: Id): Token {
  return {
    id: uid('t_'), name, asset, x, y, size: 1, color: '#e5a94c',
    bars: { pv: 10, pvMax: 10, pm: 0, pmMax: 0 }, controlledBy: [], showBars: true,
  }
}

export const DEFAULT_GRID: Grid = { type: 'square', size: 70, color: '#c9ccd1', width: 1, opacity: 0.25, show: true, snap: true, meters: 1.5, offsetX: 0, offsetY: 0 }

/** Mapa novo e vazio. A grade copia a do mapa atual, se houver, para não reconfigurar tudo. */
export function newScene(name: string, grid: Grid = DEFAULT_GRID, mapAsset?: Id): SceneData {
  return { id: uid('s_'), name, scene: { mapAsset, mapScale: 1, grid: { ...grid } }, tokens: {}, markers: {}, fog: { enabled: false, ops: [] }, walls: [] }
}

export function newCampaign(name: string): Campaign {
  const first = newScene('Mapa 1')
  return {
    v: 1, id: uid('k_'), code: newCode(), name,
    sceneId: first.id, sceneName: first.name, scene: first.scene, walls: [], scenes: {},
    tokens: {}, fog: { enabled: false, ops: [] }, characters: {}, players: {}, secrets: {},
    initiative: { entries: [], turn: 0, round: 1 }, log: [],
    markers: {}, perms: { ...DEFAULT_PERMS }, handouts: {}, audio: { ...DEFAULT_AUDIO, ambient: {} }, gmNotes: '',
  }
}

export const DEFAULT_PERMS: Perms = { ping: true, ruler: true, markers: true, conditions: true, hiddenRolls: true }
export const DEFAULT_AUDIO: Audio = { playing: false, volume: 0.7, loop: true, startedAt: 0, ambient: {} }

/** Campanha salva por uma versão antiga do site: completa o que falta, sem perder nada. */
export function migrate(c: Campaign): Campaign {
  const characters = Object.fromEntries(
    Object.entries(c.characters ?? {}).map(([id, ch]) => [id, { attacks: [], powers: [], spells: [], items: [], money: 0, notes: '', ...(ch as Partial<Character>) } as Character]),
  )
  // luz em quadrados (versão de um dia) vira tocha em metros
  const fixTokens = (tokens: Record<Id, Token>, meters: number) =>
    Object.fromEntries(Object.entries(tokens ?? {}).map(([id, t]) => {
      const { light, ...rest } = t as Token & { light?: number }
      return [id, light ? { ...rest, torch: true, torchRange: light * meters } : t]
    }))
  const scenes = Object.fromEntries(Object.entries(c.scenes ?? {}).map(([id, d]) => [id, { ...d, tokens: fixTokens(d.tokens, d.scene.grid.meters) }]))
  return {
    ...c,
    characters,
    tokens: fixTokens(c.tokens, c.scene.grid.meters),
    sceneId: c.sceneId ?? uid('s_'),
    sceneName: c.sceneName ?? 'Mapa 1',
    walls: c.walls ?? [],
    scenes,
    markers: c.markers ?? {},
    perms: { ...DEFAULT_PERMS, ...c.perms },
    handouts: c.handouts ?? {},
    audio: { ...DEFAULT_AUDIO, ...c.audio, ambient: { ...c.audio?.ambient } },
    gmNotes: c.gmNotes ?? '',
  }
}

/** Condições de Tormenta 20 (só o nome; a regra fica no livro). */
export const CONDITIONS: { name: string; short: string; color: string }[] = [
  { name: 'Abalado', short: 'Ab', color: '#8a7a4a' },
  { name: 'Agarrado', short: 'Ag', color: '#7a5a3a' },
  { name: 'Alquebrado', short: 'Aq', color: '#6b5d4a' },
  { name: 'Apavorado', short: 'Ap', color: '#a08a3a' },
  { name: 'Atordoado', short: 'At', color: '#c9a640' },
  { name: 'Caído', short: 'Ca', color: '#7a6a55' },
  { name: 'Cego', short: 'Cg', color: '#333333' },
  { name: 'Confuso', short: 'Cf', color: '#8a5aa0' },
  { name: 'Debilitado', short: 'Db', color: '#6a5a7a' },
  { name: 'Desprevenido', short: 'Dp', color: '#9a8a6a' },
  { name: 'Em chamas', short: 'Ch', color: '#d0652c' },
  { name: 'Enjoado', short: 'Ej', color: '#6a8a3a' },
  { name: 'Enredado', short: 'Er', color: '#4a7a3a' },
  { name: 'Envenenado', short: 'Ev', color: '#3a8a4a' },
  { name: 'Esmorecido', short: 'Es', color: '#5a6a8a' },
  { name: 'Exausto', short: 'Ex', color: '#5a4a3a' },
  { name: 'Fascinado', short: 'Fs', color: '#b06a9a' },
  { name: 'Fatigado', short: 'Ft', color: '#7a6a5a' },
  { name: 'Fraco', short: 'Fr', color: '#7a7a6a' },
  { name: 'Frustrado', short: 'Fu', color: '#6a6a8a' },
  { name: 'Imóvel', short: 'Im', color: '#5a5a5a' },
  { name: 'Inconsciente', short: 'In', color: '#2a2a3a' },
  { name: 'Indefeso', short: 'Id', color: '#8e3324' },
  { name: 'Lento', short: 'Le', color: '#4a6a7a' },
  { name: 'Ofuscado', short: 'Of', color: '#c0b070' },
  { name: 'Paralisado', short: 'Pa', color: '#5a7a9a' },
  { name: 'Pasmo', short: 'Ps', color: '#9a9a5a' },
  { name: 'Petrificado', short: 'Pe', color: '#7a7a7a' },
  { name: 'Sangrando', short: 'Sg', color: '#b8432e' },
  { name: 'Surdo', short: 'Sd', color: '#5a5a6a' },
  { name: 'Surpreendido', short: 'Sp', color: '#a07a3a' },
  { name: 'Vulnerável', short: 'Vu', color: '#a04a4a' },
]

export const MARKERS: Record<MarkerKind, { name: string; color: string }> = {
  acido: { name: 'Ácido', color: '#8fbf3a' },
  fogo: { name: 'Fogo', color: '#e0652c' },
  gelo: { name: 'Gelo', color: '#8ec8e8' },
  nevoa: { name: 'Névoa', color: '#b8c0c8' },
  armadilha: { name: 'Armadilha', color: '#d0453c' },
  magia: { name: 'Área de magia', color: '#a07ad8' },
  escuridao: { name: 'Escuridão', color: '#101010' },
  outro: { name: 'Outro', color: '#e3dccb' },
}

/** PM de uma magia pelo círculo (1º a 5º). */
export const spellCost = (circle: number) => [0, 1, 3, 6, 10, 15][Math.max(1, Math.min(5, Math.round(circle)))]

export const ATTACK_SKILLS = ['Luta', 'Pontaria', 'Misticismo', 'Nenhuma']

/** Bônus de ataque: perícia escolhida + bônus extra. */
export const attackBonus = (c: Character, a: Attack) => (a.skill && a.skill !== 'Nenhuma' ? skillBonus(c, a.skill) : 0) + a.bonus

/** Crítico em Tormenta 20 multiplica só os dados do dano: 1d8+4 ×3 vira 3d8+4. */
export function multiplyDice(formula: string, mult: number) {
  if (mult <= 1) return formula
  return formula.replace(/(\d*)d(\d+|%)(?!\d)(?![kK])/g, (_m, n: string, sides: string) => `${(Number(n || 1)) * mult}d${sides}`)
}

export const newAttack = (): Attack => ({ id: uid('at_'), name: 'Novo ataque', skill: 'Luta', bonus: 0, damage: '1d6', crit: 20, mult: 2, type: '' })
/**
 * Origens (Tabela 1-19): de cada lista, o personagem escolhe dois benefícios — duas perícias, dois poderes ou um de cada.
 * Amnésico é diferente: o Mestre escolhe uma perícia e um poder, ou fica o poder Lembranças Graduais.
 */
const O: [string, string, string][] = [
  ["Acólito", "Cura, Religião, Vontade", "Medicina, Membro da Igreja, Vontade de Ferro"],
  ["Amigo dos Animais", "Adestramento, Cavalgar", "Amigo Especial"],
  ["Amnésico", "", "Lembranças Graduais"],
  ["Aristocrata", "Diplomacia, Enganação, Nobreza", "Comandar, Sangue Azul"],
  ["Artesão", "Ofício, Vontade", "Frutos do Trabalho, Sortudo"],
  ["Artista", "Atuação, Enganação", "Atraente, Dom Artístico, Sortudo, Torcida"],
  ["Assistente de Laboratório", "Ofício (alquimista), Misticismo", "Esse Cheiro..., Venefício, um poder da Tormenta a sua escolha"],
  ["Batedor", "Furtividade, Percepção, Sobrevivência", "À Prova de Tudo, Estilo de Disparo, Sentidos Aguçados"],
  ["Capanga", "Luta, Intimidação", "Confissão, um poder de combate a sua escolha"],
  ["Charlatão", "Enganação, Jogatina", "Alpinista Social, Aparência Inofensiva, Sortudo"],
  ["Circense", "Acrobacia, Atuação, Reflexos", "Acrobático, Torcida, Truque de Mágica"],
  ["Criminoso", "Enganação, Furtividade, Ladinagem", "Punguista, Venefício"],
  ["Curandeiro", "Cura, Vontade", "Medicina, Médico de Campo, Venefício"],
  ["Eremita", "Misticismo, Religião, Sobrevivência", "Busca Interior, Lobo Solitário"],
  ["Escravo", "Atletismo, Fortitude, Furtividade", "Desejo de Liberdade, Vitalidade"],
  ["Estudioso", "Conhecimento, Guerra, Misticismo", "Aparência Inofensiva, Palpite Fundamentado"],
  ["Fazendeiro", "Adestramento, Cavalgar, Ofício (fazendeiro), Sobrevivência", "Água no Feijão, Ginete"],
  ["Forasteiro", "Cavalgar, Pilotagem, Sobrevivência", "Cultura Exótica, Lobo Solitário"],
  ["Gladiador", "Atuação, Luta", "Atraente, Pão e Circo, Torcida, um poder de combate a sua escolha"],
  ["Guarda", "Investigação, Luta, Percepção", "Detetive, Investigador, um poder de combate a sua escolha"],
  ["Herdeiro", "Misticismo, Nobreza, Ofício", "Comandar, Herança"],
  ["Herói Camponês", "Adestramento, Ofício", "Coração Heroico, Sortudo, Surto Heroico, Torcida"],
  ["Marujo", "Atletismo, Jogatina, Pilotagem", "Acrobático, Passagem de Navio"],
  ["Mateiro", "Atletismo, Furtividade, Sobrevivência", "Lobo Solitário, Sentidos Aguçados, Vendedor de Carcaças"],
  ["Membro de Guilda", "Diplomacia, Enganação, Misticismo, Ofício", "Foco em Perícia, Rede de Contatos"],
  ["Mercador", "Diplomacia, Intuição, Ofício", "Negociação, Proficiência, Sortudo"],
  ["Minerador", "Atletismo, Fortitude, Ofício (minerador)", "Ataque Poderoso, Escavador, Sentidos Aguçados"],
  ["Nômade", "Cavalgar, Pilotagem, Sobrevivência", "Lobo Solitário, Mochileiro, Sentidos Aguçados"],
  ["Pivete", "Furtividade, Iniciativa, Ladinagem", "Acrobático, Aparência Inofensiva, Quebra-Galho"],
  ["Refugiado", "Fortitude, Reflexos, Vontade", "Estoico, Vontade de Ferro"],
  ["Seguidor", "Adestramento, Ofício", "Antigo Mestre, Proficiência, Surto Heroico"],
  ["Selvagem", "Percepção, Reflexos, Sobrevivência", "Lobo Solitário, Vida Rústica, Vitalidade"],
  ["Soldado", "Fortitude, Guerra, Luta, Pontaria", "Influência Militar, um poder de combate a sua escolha"],
  ["Taverneiro", "Diplomacia, Jogatina, Ofício (cozinheiro)", "Gororoba, Proficiência, Vitalidade"],
  ["Trabalhador", "Atletismo, Fortitude", "Atlético, Esforçado"],
]
const split = (x: string) => x.split(', ').filter(Boolean)
export const ORIGIN_BENEFITS: Record<string, { skills: string[]; powers: string[] }> = Object.fromEntries(O.map(([n, sk, pw]) => [n, { skills: split(sk), powers: split(pw) }]))
export const ORIGINS = O.map(([n]) => n)
export const AMNESIC_NOTE = 'Amnésico: o Mestre escolhe uma perícia e um poder para você, ou você fica com o poder Lembranças Graduais.'

/** Nome do poder na ficha ("um poder de combate a sua escolha" vira um poder para renomear). */
const originPowerName = (b: string) => (b.startsWith('um poder ') ? `Poder ${b.slice(9).replace(' a sua escolha', '')} (escolha qual)` : b)
const skillOf = (b: string) => /^(.+?)(?: \((.+)\))?$/.exec(b)!

/** Marca ou desmarca um benefício da origem: perícia vira treinada, poder entra na ficha. Máximo de dois. */
export function toggleOriginBenefit(ch: Character, kind: 'pericia' | 'poder', b: string): Partial<Character> {
  const key = `${kind}:${b}`
  const picks = ch.originPicks ?? []
  const on = picks.includes(key)
  if (!on && picks.length >= 2) return {}
  const tag = `Origem: ${ch.origin}`
  const next = on ? picks.filter((x) => x !== key) : [...picks, key]
  const done = { originPicks: next, originChoice: next.length < 2 || undefined }
  if (kind === 'pericia') {
    const [, sk, craft] = skillOf(b)
    const cur = ch.skills[sk] ?? { trained: false, other: 0 }
    return { ...done, skills: { ...ch.skills, [sk]: { ...cur, trained: !on } }, ...(!on && craft && !ch.craftName ? { craftName: craft } : {}) }
  }
  const name = originPowerName(b)
  const powers = on ? ch.powers.filter((p) => !(p.tag === tag && p.name === name)) : [...ch.powers, { id: uid('po_'), name, cost: 0, text: '', group: 'raca' as const, tag }]
  return { ...done, powers }
}

/** Trocar de origem desfaz os benefícios da anterior e pede a escolha da nova. */
export function changeOrigin(ch: Character, origin: string): Partial<Character> {
  const tag = `Origem: ${ch.origin}`
  const skills = { ...ch.skills }
  for (const key of ch.originPicks ?? []) {
    const [kind, b] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
    if (kind === 'pericia') {
      const [, sk] = skillOf(b)
      if (skills[sk]) skills[sk] = { ...skills[sk], trained: false }
    }
  }
  return { origin, originPicks: undefined, originChoice: ORIGIN_BENEFITS[origin] ? true : undefined, skills, powers: ch.powers.filter((p) => p.tag !== tag) }
}
/** Os vinte deuses do Panteão. */
export const DEITIES = [
  'Aharadak', 'Allihanna', 'Arsenal', 'Azgher', 'Hyninn', 'Kallyadranoch', 'Khalmyr', 'Lena', 'Lin-Wu', 'Marah',
  'Megalokk', 'Nimb', 'Oceano', 'Sszzaas', 'Tanna-Toh', 'Tenebra', 'Thwor', 'Thyatis', 'Valkaria', 'Wynna',
]

/** Descanso de uma noite: ruim = metade do nível (mínimo 1), normal = nível, confortável = dobro, luxuoso = triplo. */
export const REST = { ruim: 'Ruim', normal: 'Normal', confortavel: 'Confortável', luxuoso: 'Luxuoso' } as const
export type RestKind = keyof typeof REST
export function restGains(level: number, kind: RestKind, care = false) {
  const lv = Math.max(1, Math.round(level))
  const base = kind === 'ruim' ? Math.max(1, Math.floor(lv / 2)) : kind === 'normal' ? lv : kind === 'confortavel' ? lv * 2 : lv * 3
  return { pv: base + (care ? lv : 0), pm: base } // cuidados prolongados: +1 PV por nível
}

/** ND em número ("1/4" → 0,25). */
export const ndValue = (nd: string | undefined) => {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(nd ?? '')
  if (m) return Number(m[1]) / Number(m[2] || 1)
  const n = Number((nd ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}
/** XP de um desafio: ND × 1.000, dividido igualmente pelo grupo. */
export const xpFor = (nds: number[]) => Math.round(nds.reduce((a, b) => a + b, 0) * 1000)

/** Limite de gasto de PM numa habilidade: o nível; o custo básico sempre pode ser pago. */
export const pmLimit = (level: number, base: number) => Math.max(Math.max(1, Math.round(level)), base)

export const newThreat = (): Threat => ({ nd: '1', defense: 15, fort: 0, ref: 0, will: 0, rd: 0, speed: '9 m', attacks: [], notes: '' })

export const newPower = (): Power => ({ id: uid('po_'), name: 'Novo poder', cost: 0, text: '' })
export const newSpell = (circle = 1): Spell => ({ id: uid('sp_'), name: 'Nova magia', circle, school: '', cost: spellCost(circle), exec: 'Padrão', range: '', text: '' })
export const newItem = (): Item => ({ id: uid('it_'), name: 'Novo item', qty: 1, slots: 1, notes: '' })

/** Espaços de carga em Tormenta 20: 10 + 2 × Força (mínimo 10, a conferir no livro). */
export const carryLimit = (c: Character) => Math.max(10, 10 + 2 * c.attrs.for)

/** PV/PM mostrados no token: os da ficha ligada, senão os do próprio token. */
export function tokenBars(c: Campaign, t: Token) {
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  return ch ? { pv: ch.pv, pvMax: ch.pvMax, pm: ch.pm, pmMax: ch.pmMax } : t.bars
}
