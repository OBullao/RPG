// Formato da campanha. O Mestre guarda o objeto inteiro; cada jogador recebe uma versão filtrada (veja viewFor).
export type Id = string

export type Grid = {
  type: 'square' | 'hex'
  size: number // px de um quadrado (ou largura do hexágono) na escala do mapa
  color: string
  width: number
  opacity: number
  show: boolean
  snap: boolean
  meters: number // metros por quadrado (Tormenta 20: 1,5)
  offsetX: number
  offsetY: number
}

export type Scene = { mapAsset?: Id; mapScale: number; grid: Grid }

export type Bars = { pv: number; pvMax: number; pm: number; pmMax: number }

export type Token = {
  id: Id
  name: string
  asset?: Id
  x: number // centro, em px do mapa
  y: number
  size: number // em quadrados
  color: string
  characterId?: Id
  bars: Bars // usado quando o token não está ligado a uma ficha
  controlledBy: Id[] // jogadores que podem mover (além do dono da ficha ligada)
  showBars: boolean // jogadores veem PV/PM?
}

export type FogOp = { mode: 'reveal' | 'hide'; kind: 'rect' | 'poly' | 'brush'; points: number[]; size?: number }

export type Attr = 'for' | 'des' | 'con' | 'int' | 'sab' | 'car'

export type SkillState = { trained: boolean; other: number }

export type Character = {
  id: Id
  name: string
  owner?: Id // jogador dono
  npc: boolean // NPC/monstro: só o Mestre vê
  locked: boolean // travada: jogador só mexe em PV/PM atuais, inventário e anotações
  portrait?: Id
  level: number
  attrs: Record<Attr, number>
  pv: number
  pvMax: number
  pvTemp: number
  pm: number
  pmMax: number
  pmTemp: number
  defenseBonus: number
  speed: number
  skills: Record<string, SkillState>
}

export type Roll = {
  formula: string
  total: number
  nat?: number // valor natural do d20 mantido
  terms: ({ kind: 'dice'; sign: 1 | -1; sides: number; rolls: number[]; kept: boolean[] } | { kind: 'num'; sign: 1 | -1; value: number })[]
}

export type LogEntry = {
  id: Id
  at: number
  authorId: Id
  author: string
  kind: 'roll' | 'chat' | 'system'
  text?: string
  label?: string
  roll?: Roll
  hidden?: boolean // rolagem oculta: só o Mestre vê
}

export type InitEntry = { id: Id; name: string; value: number; tokenId?: Id }
export type Initiative = { entries: InitEntry[]; turn: number; round: number }

export type Player = { id: Id; name: string }

export type Campaign = {
  v: 1
  id: Id
  code: string // código da sala
  name: string
  scene: Scene
  tokens: Record<Id, Token>
  fog: { enabled: boolean; ops: FogOp[] }
  characters: Record<Id, Character>
  players: Record<Id, Player>
  secrets?: Record<Id, string> // só no Mestre: segredo de cada jogador, para ninguém se passar por outro
  initiative: Initiative
  log: LogEntry[]
}

export type Action =
  | { type: 'campaign/patch'; patch: { name?: string } }
  | { type: 'scene/patch'; patch: Partial<Scene> }
  | { type: 'token/upsert'; token: Token }
  | { type: 'token/patch'; id: Id; patch: Partial<Token> }
  | { type: 'token/remove'; id: Id }
  | { type: 'fog/op'; op: FogOp }
  | { type: 'fog/set'; fog: Campaign['fog'] }
  | { type: 'char/upsert'; char: Character }
  | { type: 'char/patch'; id: Id; patch: Partial<Character> }
  | { type: 'char/remove'; id: Id }
  | { type: 'init/set'; initiative: Initiative }
  | { type: 'log/push'; entry: LogEntry }
  | { type: 'player/upsert'; player: Player; secret: string }
