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

/** O mapa cortado em pedaços (w × h px da imagem, pedaços de size px, linha a linha). Jogador só recebe os pedaços que já viu. */
export type MapTiles = { of: Id; w: number; h: number; size: number; ids: Id[] }

export type Scene = {
  mapAsset?: Id
  mapScale: number
  grid: Grid
  vision?: boolean // cone de visão ligado neste mapa
  dark?: boolean // mapa escuro: sem visão no escuro, sobra 20% do alcance (tocha ajuda)
  tiles?: MapTiles // feito sozinho no navegador do Mestre a partir de mapAsset
  terrain?: Record<string, TerrainKind> // quadrado "coluna,linha" (na hexagonal, "q,r") → tipo de terreno
}

/** Terreno pintado no mapa: difícil e água custam o dobro para andar; cobertura dá +5 na Defesa a quem está atrás. */
export type TerrainKind = 'dificil' | 'agua' | 'cobertura'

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
  conditions?: string[] // nomes de CONDITIONS (rules.ts)
  condTurns?: Record<string, number> // rodadas que faltam de cada condição (some no começo do turno em que chega a 0)
  layer?: 'gm' // Camada do Mestre: nunca sai do computador do Mestre
  facing?: number // para onde olha, em graus (0 = direita, -90 = para cima)
  vision?: { angle: number; range: number } // cone de visão: abertura em graus, alcance em metros
  lockFacing?: boolean // só o Mestre gira o cone
  darkvision?: boolean // visão no escuro (vale quando o token não tem ficha ligada)
  torch?: boolean // segurando tocha (vale quando o token não tem ficha ligada; com ficha, vale a da ficha)
  torchRange?: number // até onde a tocha ilumina, em metros (padrão 9)
  threat?: Threat // ficha de ameaça (quando não tem ficha ligada)
  down?: boolean // só no que o jogador recebe: está com 0 PV ou menos (mesmo sem ver as barras)
}

/** Porta: um trecho de parede que o Mestre abre e fecha. p = [x1, y1, x2, y2]. */
export type Door = { id: Id; p: number[]; open?: boolean }

/** Monstro guardado: o token pronto (imagem, PV, visão…) para pôr vários de uma vez. */
export type Beast = { id: Id; name: string; token: Omit<Token, 'id' | 'x' | 'y' | 'controlledBy' | 'characterId' | 'conditions' | 'condTurns' | 'facing'> }

export type MarkerKind = 'acido' | 'fogo' | 'gelo' | 'nevoa' | 'armadilha' | 'magia' | 'escuridao' | 'outro'
export type MarkerShape = 'circle' | 'square' | 'cone' | 'line'
/** Marcador de chão. points = [x1, y1, x2, y2]: centro/origem e o ponto que define tamanho e direção. */
export type Marker = {
  id: Id
  kind: MarkerKind
  shape: MarkerShape
  points: number[]
  label?: string
  owner?: Id // jogador que criou (pode mover e apagar); vazio = Mestre
  layer?: 'gm'
}

export type FogOp = { mode: 'reveal' | 'hide'; kind: 'rect' | 'poly' | 'brush'; points: number[]; size?: number }

export type Attr = 'for' | 'des' | 'con' | 'int' | 'sab' | 'car'

export type SkillState = { trained: boolean; other: number }

/** Tipo de ação de Tormenta 20 que algo gasta no turno. */
export type Exec = 'padrao' | 'movimento' | 'completa' | 'reacao' | 'livre'
/** O que já foi gasto no turno (vazio = tudo aceso). conv: a padrão virou um segundo movimento. */
export type TurnState = { std?: boolean; move?: number; react?: boolean; conv?: boolean }
export type Attack = { id: Id; name: string; skill: string; bonus: number; damage: string; crit: number; mult: number; type: string; range?: string; itemId?: Id /* ataque da arma empunhada */; exec?: Exec }
/** group 'raca': habilidade de raça ou origem; sem group: habilidade de classe ou poder. */
export type Power = { id: Id; name: string; cost: number; text: string; group?: 'raca'; tag?: string /* do livro: "Combate", "Concedido: Guerra"… */; exec?: Exec }
/** Aprimoramento de magia: custo em PM a mais e o que faz (com as palavras do jogador). */
export type Aprim = { id: Id; cost: number; text: string }
export type Spell = { id: Id; name: string; circle: number; school: string; cost: number; exec: string; range: string; text: string; area?: string; duration?: string; resist?: string; trad?: string /* Arcana, Divina */; aprims?: Aprim[] }

/** Ficha de ameaça (monstro, NPC rápido) presa ao token: o PV fica nas barras do token. Só o Mestre recebe. */
export type Threat = { nd: string; defense: number; fort: number; ref: number; will: number; rd: number; speed: string; attacks: Attack[]; notes: string }
/** Onde a peça se veste no corpo. */
export type Wear = 'cabeca' | 'peito' | 'mao' | 'pernas' | 'pes'
/** Os seis quadrados do corpo no painel de Equipamentos. */
export type EquipSlot = 'cabeca' | 'peito' | 'maoD' | 'maoE' | 'pernas' | 'pes'
export type Item = {
  id: Id; name: string; qty: number; slots: number; notes: string
  wear?: Wear // onde se veste
  def?: number // bônus na Defesa (armadura, escudo, elmo…)
  penalty?: number // penalidade de armadura
  damage?: string // arma: dano (vira ataque ao empunhar)
}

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
  attacks: Attack[]
  powers: Power[]
  spells: Spell[]
  items: Item[]
  money: number // T$
  notes: string // só o dono e o Mestre recebem
  visionRange?: number // alcance de visão em metros (cone do token ligado a esta ficha)
  darkvision?: boolean // visão no escuro
  torch?: boolean // segurando tocha
  torchRange?: number // até onde a tocha ilumina, em metros (padrão 9)
  // cabeçalho da ficha oficial
  race?: string
  origin?: string
  className?: string // classe(s)
  deity?: string
  devotion?: string // obrigações e restrições do devoto, com as palavras do jogador
  originPicks?: string[] // benefícios da origem escolhidos ("pericia:Cura", "poder:Medicina"), no máximo dois
  originChoice?: boolean // origem nova: falta escolher os dois benefícios
  size?: string
  xp?: number
  // defesa por partes: 10 + Des + armadura + escudo + outros (defenseBonus)
  armorName?: string
  armorBonus?: number
  shieldName?: string
  shieldBonus?: number
  armorPenalty?: number // tirada das perícias marcadas (Acrobacia, Furtividade, Ladinagem)
  equip?: Partial<Record<EquipSlot, Id>> // item da mochila vestido em cada quadrado do corpo
  turn?: TurnState // ações já gastas no turno de combate
  proficiencies?: string
  craftName?: string // Ofício (qual)
  spellAttr?: Attr // atributo-chave das magias (para a CD)
  pvBonus?: number // PV extras além da classe (raça, poderes)
  pmBonus?: number
  pendingLevelUp?: { from: number; to: number } // subiu de nível e ainda não aplicou os ganhos
  raceApplied?: Partial<Record<Attr, number>> // o que a raça já somou nos atributos (para desfazer ao trocar)
  raceChoice?: boolean // raça de escolha: falta pôr os +1
  classChoice?: boolean // classe nova: falta escolher perícias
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
  crit?: boolean // ataque que caiu na margem de ameaça
  detail?: string // texto do poder ou da magia usada
  to?: Id // mensagem secreta: só quem mandou, quem recebe e o Mestre veem
}

export type InitEntry = { id: Id; name: string; value: number; tokenId?: Id }
export type Initiative = { entries: InitEntry[]; turn: number; round: number }

export type Player = { id: Id; name: string }

/** O que os jogadores podem fazer (painel de permissões do Mestre). */
export type Perms = { ping: boolean; ruler: boolean; markers: boolean; conditions: boolean; hiddenRolls: boolean }

/** Pista: imagem e/ou texto que o Mestre mostra a todos ou a alguns jogadores. to vazio = todos. */
export type Handout = { id: Id; title: string; text: string; image?: Id; to: Id[]; shown: boolean; at: number }

export type Ambient = 'chuva' | 'vento' | 'fogueira' | 'caverna' | 'mar'
export type Audio = {
  track?: Id // música enviada pelo Mestre
  trackName?: string
  playing: boolean
  volume: number
  loop: boolean
  startedAt: number // muda a cada "tocar do começo"
  ambient: Partial<Record<Ambient, number>> // volume de cada som ambiente gerado no navegador
}

export type Fog = { enabled: boolean; ops: FogOp[] }

/** Um mapa pré-montado. Paredes: segmentos [x1, y1, x2, y2] que bloqueiam a visão. */
/** Explorado: células de meio quadrado ("cx,cy") que cada jogador já viu neste mapa. */
export type Explored = Record<Id, Record<string, 1>>

export type SceneData = { id: Id; name: string; scene: Scene; tokens: Record<Id, Token>; markers: Record<Id, Marker>; fog: Fog; walls: number[][]; doors?: Door[]; explored?: Explored }

export type Campaign = {
  v: 1
  id: Id
  code: string // código da sala
  name: string
  // mapa ao vivo (o que os jogadores veem) fica aqui em cima; os outros, guardados em scenes
  sceneId: Id
  sceneName: string
  scene: Scene
  tokens: Record<Id, Token>
  markers: Record<Id, Marker>
  fog: Fog
  walls: number[][]
  doors?: Door[]
  explored?: Explored
  scenes: Record<Id, SceneData>
  sight?: number[][] // só na versão de um jogador: o que os tokens dele enxergam agora
  characters: Record<Id, Character>
  players: Record<Id, Player>
  secrets?: Record<Id, string> // só no Mestre: segredo de cada jogador, para ninguém se passar por outro
  initiative: Initiative
  log: LogEntry[]
  perms: Perms
  handouts: Record<Id, Handout>
  audio: Audio
  gmNotes?: string // só no Mestre
  classNotes?: Record<string, Record<number, string>> // o que cada classe ganha em cada nível, anotado pela mesa
  bestiary?: Record<Id, Beast> // só no Mestre
  noCover?: boolean // desliga a cobertura automática nos ataques (paredes continuam impedindo)
  noFlank?: boolean // desliga o flanquear automático
}

/** Ações que mexem num mapa. Sem `scene`, valem para o mapa que o Mestre está editando (ou o ao vivo). */
export type SceneAction = (
  | { type: 'scene/patch'; patch: Partial<Scene> }
  | { type: 'scene/rename'; name: string }
  | { type: 'token/upsert'; token: Token }
  | { type: 'token/patch'; id: Id; patch: Partial<Token> }
  | { type: 'token/remove'; id: Id }
  | { type: 'marker/upsert'; marker: Marker }
  | { type: 'marker/remove'; id: Id }
  | { type: 'fog/op'; op: FogOp }
  | { type: 'fog/set'; fog: Fog }
  | { type: 'wall/add'; walls: number[][] }
  | { type: 'wall/set'; walls: number[][] }
  | { type: 'explored/reset' }
  | { type: 'scene/rescale'; k: number; grid?: Partial<Grid> } // mapa maior/menor: o que está desenhado nele acompanha
  | { type: 'door/set'; doors: Door[] }
  | { type: 'door/toggle'; id: Id }
) & { scene?: Id }

export const SCENE_ACTIONS = new Set(['scene/patch', 'scene/rename', 'token/upsert', 'token/patch', 'token/remove', 'marker/upsert', 'marker/remove', 'fog/op', 'fog/set', 'wall/add', 'wall/set', 'explored/reset', 'scene/rescale', 'door/set', 'door/toggle'])

export type Action =
  | SceneAction
  | { type: 'campaign/patch'; patch: { name?: string; noCover?: boolean; noFlank?: boolean } }
  | { type: 'scenes/add'; data: SceneData }
  | { type: 'scenes/activate'; id: Id }
  | { type: 'scenes/remove'; id: Id }
  | { type: 'char/upsert'; char: Character }
  | { type: 'char/patch'; id: Id; patch: Partial<Character> }
  | { type: 'char/remove'; id: Id }
  | { type: 'init/set'; initiative: Initiative }
  | { type: 'log/push'; entry: LogEntry }
  | { type: 'player/upsert'; player: Player; secret: string }
  | { type: 'perms/set'; perms: Perms }
  | { type: 'handout/upsert'; handout: Handout }
  | { type: 'handout/remove'; id: Id }
  | { type: 'audio/set'; audio: Audio }
  | { type: 'gmNotes/set'; text: string }
  | { type: 'classNotes/set'; cls: string; level: number; text: string }
  | { type: 'bestiary/set'; id: Id; beast?: Beast }
  | { type: 'char/originPick'; id: Id; kind: 'pericia' | 'poder'; benefit: string } // feito no Mestre, sobre a ficha atual (cliques rápidos não se perdem)
