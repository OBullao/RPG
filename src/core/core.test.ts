import { describe, expect, it } from 'vitest'
import { isFormula, roll } from './dice'
import { aimAt, aimMods, aimProblem, reachOf } from './aim'
import { applyPatches, diff } from './diff'
import { terrainExtra } from './grid'
import { GM, allowed, assetRefs, reduce, viewFor, viewForToken } from './reducer'
import { newCampaign, newCharacter, newToken, skillBonus } from './rules'
import type { Action } from './types'

const seq = (...vals: number[]) => {
  let i = 0
  return () => vals[i++ % vals.length]
}

describe('dados', () => {
  it('soma dados e bônus', () => {
    const r = roll('4d8+6', seq(1, 2, 3, 4))
    expect(r.total).toBe(16)
  })
  it('mantém o maior em 2d20kh1 e marca o natural', () => {
    const r = roll('2d20kh1+9', seq(7, 20))
    expect(r.total).toBe(29)
    expect(r.nat).toBe(20)
  })
  it('kl, d% e subtração', () => {
    expect(roll('2d20kl1', seq(5, 1)).nat).toBe(1)
    expect(roll('d%', seq(42)).total).toBe(42)
    expect(roll('1d6-2', seq(1)).total).toBe(-1)
  })
  it('recusa fórmula inválida', () => {
    expect(() => roll('1d20++2')).toThrow()
    expect(() => roll('ola')).toThrow()
    expect(() => roll('500d6')).toThrow()
    expect(isFormula('dado de ouro')).toBe(false)
    expect(isFormula('1d20 + 12')).toBe(true)
  })
  it('dado seguro fica no intervalo', () => {
    for (let i = 0; i < 500; i++) {
      const v = roll('1d6').total
      expect(v >= 1 && v <= 6).toBe(true)
    }
  })
})

describe('diff', () => {
  it('aplicar o diff reproduz o estado novo', () => {
    let a = newCampaign('Teste')
    const t = newToken('Orc', 10, 10)
    let b = reduce(a, { type: 'token/upsert', token: t })
    b = reduce(b, { type: 'fog/op', op: { mode: 'reveal', kind: 'rect', points: [0, 0, 5, 5] } })
    b = reduce(b, { type: 'token/patch', id: t.id, patch: { characterId: undefined, x: 99 } })
    expect(applyPatches(a, diff(a, b))).toEqual(b)
    a = b
    b = reduce(b, { type: 'token/remove', id: t.id })
    b = reduce(b, { type: 'fog/set', fog: { enabled: true, ops: [] } })
    expect(applyPatches(a, diff(a, b))).toEqual(b)
    expect(diff(b, b)).toEqual([])
  })
  it('lista de números que mudou vai num patch só', () => {
    const a = { sight: { p: [1, 2, 3, 4], q: [[1, 2]] } }
    const b = { sight: { p: [1, 9, 3, 4, 5, 6], q: [[1, 3]] } }
    const p = diff(a, b)
    expect(p.filter((x) => x[0][1] === 'p')).toEqual([[['sight', 'p'], [1, 9, 3, 4, 5, 6]]])
    expect(applyPatches(a, p)).toEqual(b)
    expect(diff(b, structuredClone(b))).toEqual([])
  })
})

describe('permissões', () => {
  const base = () => {
    let c = newCampaign('Teste')
    const mine = { ...newCharacter('Ayla', 'p1'), locked: true }
    const free = newCharacter('Livre')
    const npc = newCharacter('Dragão', undefined, true)
    const tok = { ...newToken('Ayla', 0, 0), characterId: mine.id }
    const orc = newToken('Orc', 0, 0)
    for (const ch of [mine, free, npc]) c = reduce(c, { type: 'char/upsert', char: ch })
    for (const t of [tok, orc]) c = reduce(c, { type: 'token/upsert', token: t })
    return { c, mine, free, npc, tok, orc }
  }

  it('jogador move só o próprio token', () => {
    const { c, tok, orc } = base()
    const mv = (id: string): Action => ({ type: 'token/patch', id, patch: { x: 5, y: 5 } })
    expect(allowed(c, 'p1', mv(tok.id))).toBe(true)
    expect(allowed(c, 'p1', mv(orc.id))).toBe(false)
    expect(allowed(c, 'p1', { type: 'token/patch', id: tok.id, patch: { size: 9 } })).toBe(false)
    expect(allowed(c, GM, mv(orc.id))).toBe(true)
  })

  it('ficha travada: só PV/PM atuais', () => {
    const { c, mine } = base()
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { pv: 3 } })).toBe(true)
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { pvMax: 99 } })).toBe(false)
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { locked: false } })).toBe(false)
    expect(allowed(c, 'p2', { type: 'char/patch', id: mine.id, patch: { pv: 3 } })).toBe(false)
  })

  it('raça, classe, origem, divindade e tamanho: o jogador escolhe uma vez, depois só o Mestre', () => {
    const c0 = newCampaign('T')
    const ch = newCharacter('Ana', 'p1')
    let c = reduce(c0, { type: 'char/upsert', char: ch })
    const set = (patch: object, who = 'p1') => allowed(c, who, { type: 'char/patch', id: ch.id, patch })
    expect(set({ race: 'Humano' })).toBe(true)
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { race: 'Humano', className: 'Guerreiro', deity: '' } })
    expect(set({ race: 'Elfo' })).toBe(false)
    expect(set({ className: 'Mago' })).toBe(false)
    expect(set({ deity: 'Khalmyr' })).toBe(true) // ainda vazia: dá para escolher
    expect(set({ size: 'Pequeno' })).toBe(true)
    expect(set({ race: 'Elfo' }, GM)).toBe(true)
    expect(set({ pv: 3 })).toBe(true)
  })

  it('jogador pega ficha livre ou cria a sua, nunca NPC', () => {
    const { c, free, npc } = base()
    expect(allowed(c, 'p2', { type: 'char/patch', id: free.id, patch: { owner: 'p2' } })).toBe(true)
    expect(allowed(c, 'p2', { type: 'char/patch', id: npc.id, patch: { owner: 'p2' } })).toBe(false)
    expect(allowed(c, 'p2', { type: 'char/upsert', char: newCharacter('Novo', 'p2') })).toBe(true)
    expect(allowed(c, 'p2', { type: 'char/upsert', char: newCharacter('Falso', 'p1') })).toBe(false)
    expect(allowed(c, 'p2', { type: 'log/push', entry: { id: 'x', at: 0, authorId: 'p2', author: 'x', kind: 'chat' } })).toBe(false)
  })

  it('a visão do jogador esconde NPC, rolagem oculta e segredos', () => {
    let { c, npc, orc } = base()
    c = reduce(c, { type: 'player/upsert', player: { id: 'p1', name: 'Ana' }, secret: 's' })
    c = reduce(c, { type: 'token/patch', id: orc.id, patch: { showBars: false, characterId: npc.id } })
    c = reduce(c, { type: 'log/push', entry: { id: 'h', at: 0, authorId: GM, author: 'Mestre', kind: 'chat', text: 'x', hidden: true } })
    const v = viewFor(c, 'p1')
    expect(v.characters[npc.id]).toBeUndefined()
    expect(v.tokens[orc.id].characterId).toBeUndefined()
    expect(v.tokens[orc.id].bars.pvMax).toBe(0)
    expect(v.log).toHaveLength(0)
    expect(v.secrets).toBeUndefined()
  })
})

describe('regras', () => {
  it('perícia: atributo + metade do nível + treino + outros', () => {
    const ch = { ...newCharacter('A'), level: 8, attrs: { for: 0, des: 3, con: 0, int: 0, sab: 0, car: 0 } }
    ch.skills = { Acrobacia: { trained: true, other: 1 } }
    expect(skillBonus(ch, 'Acrobacia')).toBe(3 + 4 + 4 + 1)
    expect(skillBonus(ch, 'Furtividade')).toBe(3 + 4)
  })
})

import { cellOf, hexCenter, pathCells, snapPoint } from './grid'
describe('grade', () => {
  const g = newCampaign('x').scene.grid // quadrada, 70px, 1,5 m
  it('reta e diagonais alternadas (1, 2, 1...)', () => {
    expect(pathCells(g, [35, 35, 35 + 70 * 4, 35])).toBe(4)
    expect(pathCells(g, [35, 35, 35 + 70 * 3, 35 + 70 * 3])).toBe(4) // 1+2+1
    // a contagem de diagonais continua entre trechos do caminho
    expect(pathCells(g, [35, 35, 105, 105, 175, 175])).toBe(3)
  })
  it('snap: centro da célula para ímpar, cruzamento para par', () => {
    expect(snapPoint(g, 80, 80, 1)).toEqual([105, 105])
    expect(snapPoint(g, 80, 80, 2)).toEqual([70, 70])
  })
  it('hexágono: centro volta para a mesma célula e distância hex', () => {
    const h = { ...g, type: 'hex' as const }
    const [x, y] = hexCenter(h, 3, -1)
    expect(cellOf(h, x + 3, y - 2)).toEqual([3, -1])
    const [x2, y2] = hexCenter(h, 0, 0)
    expect(pathCells(h, [x2, y2, x, y])).toBe(3)
  })
})

import { fogged } from './fog'
import { migrate, multiplyDice, spellCost } from './rules'
import type { Campaign, Marker } from './types'

describe('etapa 2: segredos que nem saem do Mestre', () => {
  const setup = () => {
    let c = newCampaign('Teste')
    const mine = newCharacter('Ayla', 'p1')
    const other = { ...newCharacter('Bruno', 'p2'), notes: 'segredo do Bruno' }
    const tok = { ...newToken('Ayla', 35, 35), characterId: mine.id }
    const orc = newToken('Orc', 500, 500)
    const spy = { ...newToken('Espião', 700, 700), layer: 'gm' as const }
    for (const ch of [mine, other]) c = reduce(c, { type: 'char/upsert', char: ch })
    for (const t of [tok, orc, spy]) c = reduce(c, { type: 'token/upsert', token: t })
    return { c, mine, other, tok, orc, spy }
  }

  it('token na Camada do Mestre não chega ao jogador, nem na iniciativa', () => {
    let { c, spy, orc } = setup()
    c = reduce(c, { type: 'init/set', initiative: { entries: [{ id: 'a', name: 'Espião', value: 20, tokenId: spy.id }, { id: 'b', name: 'Orc', value: 10, tokenId: orc.id }], turn: 0, round: 1 } })
    const v = viewFor(c, 'p1')
    expect(v.tokens[spy.id]).toBeUndefined()
    expect(v.initiative.entries.map((e) => e.name)).toEqual(['Orc'])
    expect(v.initiative.turn).toBe(-1) // vez do escondido: ninguém aceso
    expect(viewFor(c, GM).tokens[spy.id]).toBeDefined()
  })

  it('token coberto pela névoa não é enviado; o próprio token sempre é', () => {
    let { c, tok, orc } = setup()
    c = reduce(c, { type: 'fog/set', fog: { enabled: true, ops: [] } })
    let v = viewFor(c, 'p1')
    expect(v.tokens[orc.id]).toBeUndefined()
    expect(v.tokens[tok.id]).toBeDefined()
    c = reduce(c, { type: 'fog/op', op: { mode: 'reveal', kind: 'rect', points: [400, 400, 600, 600] } })
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeDefined()
    c = reduce(c, { type: 'fog/op', op: { mode: 'hide', kind: 'brush', points: [480, 480, 520, 520], size: 60 } })
    v = viewFor(c, 'p1')
    expect(v.tokens[orc.id]).toBeUndefined()
  })

  it('névoa: polígono e pincel', () => {
    const fog: Campaign['fog'] = { enabled: true, ops: [{ mode: 'reveal', kind: 'poly', points: [0, 0, 100, 0, 0, 100] }] }
    expect(fogged(fog, 10, 10)).toBe(false)
    expect(fogged(fog, 90, 90)).toBe(true)
    expect(fogged({ enabled: true, ops: [{ mode: 'reveal', kind: 'brush', points: [0, 0, 100, 0], size: 20 }] }, 50, 9)).toBe(false)
    expect(fogged({ enabled: false, ops: [] }, 50, 50)).toBe(false)
  })

  it('notas de outro jogador e do Mestre não chegam', () => {
    let { c, other } = setup()
    c = reduce(c, { type: 'gmNotes/set', text: 'o duque é o vilão' })
    const v = viewFor(c, 'p1')
    expect(v.characters[other.id].notes).toBe('')
    expect(v.gmNotes).toBeUndefined()
    expect(viewFor(c, 'p2').characters[other.id].notes).toBe('segredo do Bruno')
  })

  it('pista só para quem está na lista, e só depois de mostrada', () => {
    let { c } = setup()
    c = reduce(c, { type: 'handout/upsert', handout: { id: 'h1', title: 'Carta', text: 'x', to: ['p2'], shown: true, at: 1 } })
    c = reduce(c, { type: 'handout/upsert', handout: { id: 'h2', title: 'Mapa', text: 'y', to: [], shown: false, at: 2 } })
    expect(Object.keys(viewFor(c, 'p1').handouts)).toEqual([])
    expect(Object.keys(viewFor(c, 'p2').handouts)).toEqual(['h1'])
    c = reduce(c, { type: 'handout/upsert', handout: { ...c.handouts.h2, shown: true } })
    expect(Object.keys(viewFor(c, 'p1').handouts)).toEqual(['h2'])
  })
})

describe('etapa 2: permissões novas', () => {
  const base = () => {
    let c = newCampaign('Teste')
    const mine = { ...newCharacter('Ayla', 'p1'), locked: true }
    const tok = { ...newToken('Ayla', 0, 0), characterId: mine.id }
    const orc = newToken('Orc', 0, 0)
    c = reduce(c, { type: 'char/upsert', char: mine })
    for (const t of [tok, orc]) c = reduce(c, { type: 'token/upsert', token: t })
    return { c, mine, tok, orc }
  }
  const mk = (p: Partial<Marker> = {}): Marker => ({ id: 'm_abc', kind: 'fogo', shape: 'circle', points: [0, 0, 70, 0], owner: 'p1', ...p })

  it('marcadores: jogador põe e apaga os seus; nunca na Camada do Mestre', () => {
    let { c } = base()
    expect(allowed(c, 'p1', { type: 'marker/upsert', marker: mk() })).toBe(true)
    expect(allowed(c, 'p1', { type: 'marker/upsert', marker: mk({ owner: 'p2' }) })).toBe(false)
    expect(allowed(c, 'p1', { type: 'marker/upsert', marker: mk({ layer: 'gm' }) })).toBe(false)
    expect(allowed(c, 'p1', { type: 'marker/upsert', marker: mk({ kind: 'lava' as never }) })).toBe(false)
    c = reduce(c, { type: 'marker/upsert', marker: mk() })
    expect(allowed(c, 'p1', { type: 'marker/remove', id: 'm_abc' })).toBe(true)
    expect(allowed(c, 'p2', { type: 'marker/remove', id: 'm_abc' })).toBe(false)
    expect(allowed(c, 'p2', { type: 'marker/upsert', marker: mk({ owner: 'p2' }) })).toBe(false) // id de outro
    c = reduce(c, { type: 'perms/set', perms: { ...c.perms, markers: false } })
    expect(allowed(c, 'p1', { type: 'marker/upsert', marker: mk({ id: 'm_new' }) })).toBe(false)
  })

  it('condições: no próprio token, só nomes conhecidos, se o Mestre deixar', () => {
    let { c, tok, orc } = base()
    const cond = (id: string, conditions: string[]): Action => ({ type: 'token/patch', id, patch: { conditions } })
    expect(allowed(c, 'p1', cond(tok.id, ['Caído', 'Sangrando']))).toBe(true)
    expect(allowed(c, 'p1', cond(tok.id, ['Invencível']))).toBe(false)
    expect(allowed(c, 'p1', cond(orc.id, ['Caído']))).toBe(false)
    c = reduce(c, { type: 'perms/set', perms: { ...c.perms, conditions: false } })
    expect(allowed(c, 'p1', cond(tok.id, ['Caído']))).toBe(false)
  })

  it('ficha travada: mochila, dinheiro e notas sim; ataques e magias não', () => {
    const { c, mine } = base()
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { items: [], money: 50, notes: 'oi' } })).toBe(true)
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { attacks: [] } })).toBe(false)
    expect(allowed(c, 'p1', { type: 'char/patch', id: mine.id, patch: { spells: [] } })).toBe(false)
  })

  it('jogador nunca mexe em pista, som, permissões ou notas do Mestre', () => {
    const { c } = base()
    expect(allowed(c, 'p1', { type: 'handout/upsert', handout: { id: 'h', title: '', text: '', to: [], shown: true, at: 0 } })).toBe(false)
    expect(allowed(c, 'p1', { type: 'audio/set', audio: c.audio })).toBe(false)
    expect(allowed(c, 'p1', { type: 'perms/set', perms: c.perms })).toBe(false)
    expect(allowed(c, 'p1', { type: 'gmNotes/set', text: '' })).toBe(false)
  })
})

describe('etapa 2: regras', () => {
  it('crítico multiplica só os dados', () => {
    expect(multiplyDice('1d8+4', 3)).toBe('3d8+4')
    expect(multiplyDice('2d6+1d4+2', 2)).toBe('4d6+2d4+2')
    expect(multiplyDice('d12', 2)).toBe('2d12')
    expect(multiplyDice('1d8+4', 1)).toBe('1d8+4')
  })
  it('custo de magia por círculo', () => {
    expect([1, 2, 3, 4, 5].map(spellCost)).toEqual([1, 3, 6, 10, 15])
  })
  it('campanha antiga ganha os campos novos sem perder nada', () => {
    const old = newCampaign('Velha') as Partial<Campaign>
    const ch = newCharacter('A') as Partial<ReturnType<typeof newCharacter>>
    delete ch.attacks
    delete ch.notes
    delete old.markers
    delete old.perms
    delete old.handouts
    delete old.audio
    old.characters = { [ch.id!]: ch as never }
    const m = migrate(old as Campaign)
    expect(m.markers).toEqual({})
    expect(m.perms.ping).toBe(true)
    expect(m.audio.ambient).toEqual({})
    expect(m.characters[ch.id!].attacks).toEqual([])
    expect(m.characters[ch.id!].notes).toBe('')
    expect(m.characters[ch.id!].name).toBe('A')
  })
})

import { activeData, asActive, ALL as EVERYONE } from './reducer'
import { newScene } from './rules'
import { seenBy, visionPolygon } from './vision'
describe('mapas pré-montados', () => {
  it('prepara outro mapa sem mexer no ao vivo e depois mostra', () => {
    let c = newCampaign('x')
    const live = c.sceneId
    const prep = newScene('Cripta')
    c = reduce(c, { type: 'scenes/add', data: prep })
    c = reduce(c, { type: 'token/upsert', token: newToken('Esqueleto', 0, 0), scene: prep.id })
    c = reduce(c, { type: 'wall/add', walls: [[0, 0, 100, 0]], scene: prep.id })
    expect(Object.keys(c.tokens)).toHaveLength(0) // ao vivo intocado
    expect(Object.keys(c.scenes[prep.id].tokens)).toHaveLength(1)
    expect(asActive(c, prep.id).walls).toHaveLength(1)
    c = reduce(c, { type: 'scenes/activate', id: prep.id })
    expect(c.sceneId).toBe(prep.id)
    expect(c.sceneName).toBe('Cripta')
    expect(Object.keys(c.tokens)).toHaveLength(1)
    expect(c.scenes[live]).toBeDefined() // o antigo foi guardado
    expect(c.scenes[prep.id]).toBeUndefined()
    expect(reduce(c, { type: 'scenes/remove', id: c.sceneId })).toBe(c) // não apaga o ao vivo
  })
  it('jogador não mexe em mapa guardado e não recebe a biblioteca', () => {
    let c = newCampaign('x')
    const prep = newScene('Cripta')
    c = reduce(c, { type: 'scenes/add', data: prep })
    expect(allowed(c, 'p1', { type: 'marker/remove', id: 'm_x', scene: prep.id })).toBe(false)
    const v = viewFor(c, 'p1')
    expect(Object.keys(v.scenes)).toHaveLength(0)
    expect(v.walls).toHaveLength(0)
    expect(activeData(c).id).toBe(c.sceneId)
  })
})

describe('cone de visão', () => {
  it('parede corta a visão e o cone respeita a abertura', () => {
    const open = visionPolygon(0, 0, 0, 90, 500, [])
    const walled = visionPolygon(0, 0, 0, 90, 500, [[100, -300, 100, 300]])
    const maxX = (p: number[]) => Math.max(...p.filter((_, i) => i % 2 === 0))
    expect(maxX(open)).toBeGreaterThan(450)
    expect(maxX(walled)).toBeLessThanOrEqual(101)
    const t = (x: number, y: number) => ({ ...newToken('a', x, y), size: 0.1 })
    const g = newCampaign('x').scene.grid
    expect(seenBy([open], t(300, 0), g)).toBe(true)
    expect(seenBy([open], t(-300, 0), g)).toBe(false) // atrás
    expect(seenBy([open], t(0, 400), g)).toBe(false) // fora dos 90°
    expect(seenBy([walled], t(300, 0), g)).toBe(false) // atrás da parede
    expect(visionPolygon(0, 0, 0, 360, 200, []).length).toBeGreaterThan(200) // 360°: contorno inteiro
  })
  it('jogador só recebe o que seus tokens veem; Mestre vê tudo', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 90, range: 15 } }
    const ahead = newToken('Orc', 105 + 70 * 5, 105)
    const behind = newToken('Lobo', 105 - 70 * 3, 105)
    const walled = newToken('Ogro', 105 + 70 * 3, 105 + 70 * 6)
    for (const t of [me, ahead, behind, walled]) c = reduce(c, { type: 'token/upsert', token: t })
    let v = viewFor(c, 'p1')
    expect(Object.keys(v.tokens).sort()).toEqual([ahead.id, me.id].sort())
    expect(v.sight).toHaveLength(2) // cone + percepção em volta
    c = reduce(c, { type: 'wall/add', walls: [[200, 0, 200, 400]] })
    v = viewFor(c, 'p1')
    expect(v.tokens[ahead.id]).toBeUndefined() // agora atrás da parede
    expect(Object.keys(viewFor(c, GM).tokens)).toHaveLength(4)
    expect(viewFor(c, EVERYONE).tokens[me.id]).toBeDefined()
    expect(viewFor(c, 'p2').tokens[me.id]).toBeUndefined() // p2 não tem olhos aqui
    // Mestre pelos olhos do Lobo (oculto, cone estreito para a direita): vê a Ayla à frente; o Orc fica atrás da parede e o Ogro fora do cone
    c = reduce(c, { type: 'token/upsert', token: { ...c.tokens[behind.id], facing: 0, layer: 'gm', vision: { angle: 60, range: 15 } } })
    const eyes = viewForToken(c, behind.id)
    expect(Object.keys(eyes.tokens).sort()).toEqual([behind.id, me.id].sort())
    expect(eyes.walls).toHaveLength(0)
  })
  it('girar: quem move gira, a menos que o Mestre trave', () => {
    let c = newCampaign('x')
    const t = { ...newToken('Ayla', 0, 0), controlledBy: ['p1'] }
    c = reduce(c, { type: 'token/upsert', token: t })
    const turn: Action = { type: 'token/patch', id: t.id, patch: { facing: 45 } }
    expect(allowed(c, 'p1', turn)).toBe(true)
    expect(allowed(c, 'p2', turn)).toBe(false)
    c = reduce(c, { type: 'token/patch', id: t.id, patch: { lockFacing: true } })
    expect(allowed(c, 'p1', turn)).toBe(false)
  })
  it('campanha antiga ganha mapa e paredes', () => {
    const { sceneId: _a, sceneName: _b, walls: _w, scenes: _s, ...old } = newCampaign('velha')
    const m = migrate(old as Campaign)
    expect(m.sceneId).toBeTruthy()
    expect(m.walls).toEqual([])
    expect(m.scenes).toEqual({})
  })
})

import { visionRange } from './vision'
describe('cone que dissolve a névoa', () => {
  it('cone abre a névoa; área revelada mostra o mapa, mas tokens só na visão atual; mapa escuro corta para 1/3', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    c = reduce(c, { type: 'fog/set', fog: { enabled: true, ops: [] } }) // tudo coberto
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 90, range: 15 } }
    const ahead = newToken('Orc', 105 + 70 * 5, 105)
    const behind = newToken('Lobo', 105 - 70 * 3, 105)
    for (const t of [me, ahead, behind]) c = reduce(c, { type: 'token/upsert', token: t })
    const marker: Marker = { id: 'm_x', kind: 'fogo', shape: 'circle', points: [105 - 70 * 3, 105, 105 - 70 * 2, 105] }
    c = reduce(c, { type: 'marker/upsert', marker })
    const sees = (id: string) => !!viewFor(c, 'p1').tokens[id]
    expect(sees(ahead.id)).toBe(true) // coberto pela névoa, mas dentro do cone
    expect(sees(behind.id)).toBe(false)
    expect(viewFor(c, 'p1').markers[marker.id]).toBeUndefined()
    c = reduce(c, { type: 'fog/op', op: { mode: 'reveal', kind: 'rect', points: [-300, 0, 0, 200] } })
    expect(sees(behind.id)).toBe(false) // revelado: o mapa aparece, o token não
    expect(viewFor(c, 'p1').markers[marker.id]).toBeDefined() // marcador de chão é cenário
    c = reduce(c, { type: 'scene/patch', patch: { dark: true } })
    expect(visionRange(c, c.tokens[me.id])).toBe(3) // 20% de 15 m
    expect(sees(ahead.id)).toBe(false) // 5 quadrados = 7,5 m > 3 m
    c = reduce(c, { type: 'token/patch', id: me.id, patch: { darkvision: true } })
    expect(sees(ahead.id)).toBe(true)
  })
  it('percepção de 0,5 quadrado em volta, cortada por parede', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 60, range: 15 } }
    const near = newToken('Rato', 105 - 70, 105) // logo atrás, colado
    const far = newToken('Lobo', 105 - 140, 105) // dois quadrados atrás
    for (const t of [me, near, far]) c = reduce(c, { type: 'token/upsert', token: t })
    const sees = (id: string) => !!viewFor(c, 'p1').tokens[id]
    expect(sees(near.id)).toBe(true)
    expect(sees(far.id)).toBe(false)
    c = reduce(c, { type: 'wall/add', walls: [[90, 0, 90, 300]] })
    expect(sees(near.id)).toBe(false)
  })
  it('explorado: o que o jogador já viu fica guardado (mapa sim, tokens não)', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 90, range: 15 } }
    const orc = newToken('Orc', 105 + 70 * 5, 105)
    for (const t of [me, orc]) c = reduce(c, { type: 'token/upsert', token: t })
    const cellOrc = `${Math.floor(orc.x / 35)},${Math.floor(orc.y / 35)}`
    expect(c.explored?.p1?.[cellOrc]).toBe(1)
    c = reduce(c, { type: 'token/patch', id: me.id, patch: { facing: 180 } }) // vira de costas
    const v = viewFor(c, 'p1')
    expect(v.tokens[orc.id]).toBeUndefined()
    expect(v.explored?.p1?.[cellOrc]).toBe(1) // continua explorado
    expect(viewFor(c, 'p2').explored?.p1).toBeUndefined() // ninguém recebe o explorado dos outros
    c = reduce(c, { type: 'explored/reset' })
    expect(c.explored).toEqual({})
  })
  it('token ligado a ficha usa o alcance e a visão no escuro da ficha', () => {
    let c = newCampaign('x')
    const ch = { ...newCharacter('Ayla', 'p1'), visionRange: 30, darkvision: false }
    c = reduce(c, { type: 'char/upsert', char: ch })
    c = reduce(c, { type: 'scene/patch', patch: { dark: true } })
    const t = { ...newToken('Ayla', 0, 0), characterId: ch.id, vision: { angle: 90, range: 99 } }
    expect(visionRange(c, t)).toBe(6) // 30 m vira 6 m (20%)
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { darkvision: true } })
    expect(visionRange(c, t)).toBe(30)
  })
})

import { defense, skillUsable, spellDC } from './rules'
describe('ficha completa de Tormenta 20', () => {
  it('defesa por partes, penalidade de armadura, perícia só treinada e CD', () => {
    const ch = { ...newCharacter('A'), level: 6, attrs: { for: 0, des: 2, con: 0, int: 4, sab: 1, car: 0 } }
    Object.assign(ch, { armorBonus: 5, shieldBonus: 2, defenseBonus: 1, armorPenalty: 2, spellAttr: 'sab' })
    expect(defense(ch)).toBe(10 + 2 + 5 + 2 + 1)
    expect(skillBonus(ch, 'Acrobacia')).toBe(2 + 3 - 2) // penalidade de armadura
    expect(skillBonus(ch, 'Pontaria')).toBe(2 + 3) // sem penalidade
    expect(skillUsable(ch, 'Misticismo')).toBe(false)
    ch.skills = { Misticismo: { trained: true, other: 0 } }
    expect(skillUsable(ch, 'Misticismo')).toBe(true)
    expect(skillUsable(ch, 'Percepção')).toBe(true)
    expect(spellDC(ch)).toBe(10 + 3 + 1)
  })
})

import { classMax, levelForXp, levelGains, xpForLevel } from './rules'
describe('ficha automática: XP, classe e subida de nível', () => {
  it('tabela de XP', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 1000, 3000, 6000, 10000])
    expect(levelForXp(0)).toBe(1)
    expect(levelForXp(2999)).toBe(2)
    expect(levelForXp(10000)).toBe(5)
    expect(levelForXp(10 ** 9)).toBe(20)
  })
  it('classe calcula PV e PM; XP sobe o nível e deixa a subida pendente', () => {
    let c = newCampaign('x')
    const ch = { ...newCharacter('Ayla', 'p1'), attrs: { for: 0, des: 0, con: 2, int: 0, sab: 3, car: 0 } }
    c = reduce(c, { type: 'char/upsert', char: ch })
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { className: 'Clérigo' } })
    let a = c.characters[ch.id]
    expect([a.pvMax, a.pmMax, a.spellAttr]).toEqual([16 + 2, 5, 'sab'])
    expect([a.pv, a.pm]).toEqual([18, 5]) // ficha nova estava cheia: continua cheia
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { xp: 3500 } })
    a = c.characters[ch.id]
    expect(a.level).toBe(3)
    expect(a.pendingLevelUp).toEqual({ from: 1, to: 3 })
    expect([a.pvMax, a.pmMax]).toEqual([18 + 2 * (4 + 2), 15])
    expect(levelGains(a, 1, 3)).toEqual({ pv: 12, pm: 10, known: true })
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { pvBonus: 3 } })
    expect(c.characters[ch.id].pvMax).toBe(33)
    expect(classMax({ ...a, className: 'Outra' })).toBeNull()
  })
})

import { RACES } from './rules'
describe('raças e perícias de classe', () => {
  it('raça soma os atributos e, ao trocar, desfaz a anterior', () => {
    let c = newCampaign('x')
    const ch = newCharacter('A', 'p1')
    c = reduce(c, { type: 'char/upsert', char: ch })
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { race: 'Anão' } })
    expect(c.characters[ch.id].attrs).toMatchObject({ con: 2, sab: 1, des: -1 })
    expect(c.characters[ch.id].raceChoice).toBeUndefined()
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { race: 'Lefou' } })
    const a = c.characters[ch.id]
    expect(a.attrs).toEqual({ for: 0, des: 0, con: 0, int: 0, sab: 0, car: -1 }) // Anão desfeito, Lefou Car −1
    expect(a.raceChoice).toBe(true) // falta escolher os +1
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { race: 'Outra' } })
    expect(c.characters[ch.id].attrs.car).toBe(0)
    expect(RACES.find((r) => r.name === 'Osteon')?.choose?.except).toBe('con')
  })
  it('classe marca as perícias fixas e não desmarca as outras', () => {
    let c = newCampaign('x')
    const ch = { ...newCharacter('A', 'p1'), skills: { Furtividade: { trained: true, other: 1 } } }
    c = reduce(c, { type: 'char/upsert', char: ch })
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { className: 'Guerreiro' } })
    const a = c.characters[ch.id]
    expect(a.skills.Fortitude.trained).toBe(true)
    expect(a.skills.Luta).toBeUndefined() // Luta ou Pontaria: escolha do jogador
    expect(a.skills.Furtividade).toEqual({ trained: true, other: 1 })
    expect(a.classChoice).toBe(true)
  })
})

describe('combate e conversa', () => {
  it('condição com prazo perde uma rodada no começo do turno do token e sai em 0', () => {
    let c = newCampaign('x')
    const orc = { ...newToken('Orc', 0, 0), conditions: ['Caído', 'Abalado'], condTurns: { Caído: 2 } }
    c = reduce(c, { type: 'token/upsert', token: orc })
    const entries = [{ id: 'i1', name: 'Ayla', value: 20 }, { id: 'i2', name: 'Orc', value: 10, tokenId: orc.id }]
    c = reduce(c, { type: 'init/set', initiative: { entries, turn: 0, round: 1 } })
    c = reduce(c, { type: 'init/set', initiative: { entries, turn: 1, round: 1 } }) // vez do Orc
    expect(c.tokens[orc.id].condTurns).toEqual({ Caído: 1 })
    c = reduce(c, { type: 'init/set', initiative: { entries, turn: 1, round: 1 } }) // mesma vez: não conta de novo
    expect(c.tokens[orc.id].condTurns).toEqual({ Caído: 1 })
    c = reduce(c, { type: 'init/set', initiative: { entries, turn: 0, round: 2 } })
    c = reduce(c, { type: 'init/set', initiative: { entries, turn: 1, round: 2 } })
    expect(c.tokens[orc.id].conditions).toEqual(['Abalado']) // sem prazo fica
    expect(c.log.at(-1)?.text).toBe('Orc: acabou Caído.')
    c = reduce(c, { type: 'token/patch', id: orc.id, patch: { condTurns: { Abalado: 3 } } })
    c = reduce(c, { type: 'token/patch', id: orc.id, patch: { conditions: [] } })
    expect(c.tokens[orc.id].condTurns).toEqual({}) // tirou a condição, tirou a contagem
  })
  it('mensagem secreta: só quem mandou, quem recebe e o Mestre veem', () => {
    let c = newCampaign('x')
    const msg = (id: string, authorId: string, to?: string) => ({ type: 'log/push', entry: { id, at: 0, authorId, author: authorId, kind: 'chat', text: 'oi', to } }) as Action
    c = reduce(c, msg('l1', 'p1', GM))
    c = reduce(c, msg('l2', GM, 'p2'))
    c = reduce(c, msg('l3', 'p3'))
    const ids = (pid: string) => viewFor(c, pid).log.map((e) => e.id)
    expect(ids('p1')).toEqual(['l1', 'l3'])
    expect(ids('p2')).toEqual(['l2', 'l3'])
    expect(ids('p3')).toEqual(['l3'])
    expect(ids(GM)).toEqual(['l1', 'l2', 'l3'])
  })
})

describe('portas, tochas e tamanho do mapa', () => {
  it('porta fechada bloqueia a visão; aberta, libera e o que se vê entra no explorado', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 60, range: 15 } }
    const orc = newToken('Orc', 105 + 70 * 4, 105)
    for (const t of [me, orc]) c = reduce(c, { type: 'token/upsert', token: t })
    c = reduce(c, { type: 'door/set', doors: [{ id: 'd1', p: [250, 0, 250, 210] }] })
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeUndefined()
    expect(viewFor(c, 'p1').doors).toBeUndefined() // jogador não recebe as portas
    c = reduce(c, { type: 'door/toggle', id: 'd1' })
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeDefined()
    expect(c.explored?.p1?.[`${Math.floor(orc.x / 35)},${Math.floor(orc.y / 35)}`]).toBe(1)
  })
  it('mapa escuro: a tocha de outro token não aumenta a visão de quem não segura tocha', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true, dark: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 60, range: 15 } } // 15 m vira 5 m
    const orc = newToken('Orc', 105 + 70 * 7, 105) // 10,5 m: longe demais no escuro
    const back = newToken('Rato', 105 - 70 * 4, 105) // atrás dela
    for (const t of [me, orc, back]) c = reduce(c, { type: 'token/upsert', token: t })
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeUndefined()
    c = reduce(c, { type: 'token/patch', id: orc.id, patch: { torch: true, torchRange: 3 } }) // o orc carrega uma tocha
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeUndefined() // ela continua com 3 m: a tocha é do orc
    c = reduce(c, { type: 'token/patch', id: me.id, patch: { torch: true, torchRange: 12 } }) // ela acende a dela
    expect(viewFor(c, 'p1').tokens[orc.id]).toBeDefined()
    expect(viewFor(c, 'p1').tokens[back.id]).toBeUndefined() // atrás dela: fora do cone
  })
  it('aumentar o mapa leva junto paredes, névoa e posições; tokens e marcadores mantêm o tamanho', () => {
    let c = newCampaign('x')
    const t = newToken('Ayla', 100, 50)
    c = reduce(c, { type: 'token/upsert', token: t })
    c = reduce(c, { type: 'wall/add', walls: [[0, 0, 100, 0]] })
    c = reduce(c, { type: 'marker/upsert', marker: { id: 'm_1', kind: 'fogo', shape: 'circle', points: [100, 100, 170, 100] } })
    c = reduce(c, { type: 'fog/op', op: { mode: 'reveal', kind: 'rect', points: [0, 0, 50, 50] } })
    c = reduce(c, { type: 'scene/rescale', k: 2, grid: { offsetX: 10 } })
    expect(c.scene.mapScale).toBe(2)
    expect(c.scene.grid.offsetX).toBe(10)
    expect([c.tokens[t.id].x, c.tokens[t.id].y, c.tokens[t.id].size]).toEqual([200, 100, 1])
    expect(c.walls[0]).toEqual([0, 0, 200, 0])
    expect(c.markers.m_1.points).toEqual([200, 200, 270, 200])
    expect(c.fog.ops[0].points).toEqual([0, 0, 100, 100])
  })
})

describe('mapa escondido de verdade', () => {
  it('com névoa, o jogador recebe só os pedaços revelados ou vistos, nunca a imagem inteira', () => {
    let c = newCampaign('x')
    const tiles = { of: 'a_map', w: 1024, h: 1024, size: 512, ids: ['a_t0', 'a_t1', 'a_t2', 'a_t3'] }
    c = reduce(c, { type: 'scene/patch', patch: { mapAsset: 'a_map', tiles } })
    expect(viewFor(c, 'p1').scene.mapAsset).toBe('a_map') // sem névoa nem cone: o mapa inteiro
    c = reduce(c, { type: 'fog/set', fog: { enabled: true, ops: [{ mode: 'reveal', kind: 'rect', points: [10, 10, 100, 100] }] } })
    let v = viewFor(c, 'p1')
    expect(v.scene.mapAsset).toBeUndefined()
    expect(v.scene.tiles?.ids).toEqual(['a_t0', '', '', ''])
    expect(assetRefs(v)).not.toContain('a_map')
    expect(assetRefs(v)).toContain('a_t0')
    // cone: o que o token vê agora abre o pedaço de baixo à direita
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    c = reduce(c, { type: 'token/upsert', token: { ...newToken('Ayla', 800, 800), controlledBy: ['p1'], vision: { angle: 60, range: 3 } } })
    v = viewFor(c, 'p1')
    expect(v.scene.tiles?.ids[3]).toBe('a_t3')
    expect(viewFor(c, 'p2').scene.tiles?.ids[3]).toBe('') // outro jogador não
  })
})

describe('escuridão de 80% e tocha', () => {
  it('sem visão no escuro sobra 20%; com tocha enxerga até onde ela ilumina; visão no escuro ignora', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true, dark: true } })
    const ch = { ...newCharacter('Ayla', 'p1'), visionRange: 18 }
    c = reduce(c, { type: 'char/upsert', char: ch })
    const t = { ...newToken('Ayla', 0, 0), characterId: ch.id }
    expect(visionRange(c, t)).toBeCloseTo(3.6)
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { torch: true } }) // tocha padrão: 9 m
    expect(visionRange(c, t)).toBe(9)
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { torchRange: 30 } })
    expect(visionRange(c, t)).toBe(18) // não passa do alcance normal
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { darkvision: true, torch: false } })
    expect(visionRange(c, t)).toBe(18)
    c = reduce(c, { type: 'scene/patch', patch: { dark: false } })
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { darkvision: false } })
    expect(visionRange(c, t)).toBe(18) // iluminado: alcance cheio
  })
  it('jogador acende a tocha da própria ficha travada e do próprio token; tocha antiga em quadrados vira metros', () => {
    let c = newCampaign('x')
    const ch = { ...newCharacter('Ayla', 'p1'), locked: true }
    const tok = { ...newToken('Lanterna', 0, 0), controlledBy: ['p1'] }
    c = reduce(c, { type: 'char/upsert', char: ch })
    c = reduce(c, { type: 'token/upsert', token: tok })
    expect(allowed(c, 'p1', { type: 'char/patch', id: ch.id, patch: { torch: true } })).toBe(true)
    expect(allowed(c, 'p1', { type: 'char/patch', id: ch.id, patch: { torchRange: 99 } })).toBe(false)
    expect(allowed(c, 'p1', { type: 'token/patch', id: tok.id, patch: { torch: true } })).toBe(true)
    const old = { ...c, tokens: { [tok.id]: { ...tok, light: 4 } as typeof tok } }
    const m = migrate(old)
    expect([m.tokens[tok.id].torch, m.tokens[tok.id].torchRange]).toEqual([true, 6])
  })
})

describe('exploração contínua', () => {
  it('andar rápido não deixa buraco: o caminho inteiro entra no explorado, até para token sem jogador', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: -90, vision: { angle: 30, range: 3 } } // olhando para cima
    const npc = { ...newToken('Guarda', 105, 805), facing: -90, vision: { angle: 30, range: 3 } }
    for (const t of [me, npc]) c = reduce(c, { type: 'token/upsert', token: t })
    c = reduce(c, { type: 'token/patch', id: me.id, patch: { x: 105 + 70 * 5 } }) // um arrasto só, 5 quadrados para a direita
    const mid = `${Math.floor((105 + 70 * 2.5) / 35)},${Math.floor(105 / 35)}` // meio do caminho, onde ela passou
    expect(c.explored?.p1?.[mid]).toBe(1)
    expect(c.explored?.['t:' + me.id]?.[mid]).toBe(1)
    c = reduce(c, { type: 'token/patch', id: npc.id, patch: { x: 105 + 70 * 5 } })
    const midNpc = `${Math.floor((105 + 70 * 2.5) / 35)},${Math.floor(805 / 35)}`
    expect(c.explored?.['t:' + npc.id]?.[midNpc]).toBe(1) // inimigo também guarda o que viu
    expect(viewForToken(c, npc.id).explored?.['~olhos']?.[midNpc]).toBe(1) // e aparece em "Ver pelos olhos dele"
    expect(viewFor(c, 'p1').explored?.p1?.[midNpc]).toBeUndefined() // jogador não recebe a memória do inimigo
  })
  it('girar o cone de uma vez registra tudo que ele varreu no caminho', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    const me = { ...newToken('Ayla', 700, 700), controlledBy: ['p1'], facing: 0, vision: { angle: 20, range: 4.5 } }
    c = reduce(c, { type: 'token/upsert', token: me })
    c = reduce(c, { type: 'token/patch', id: me.id, patch: { facing: 160 } }) // quase meia-volta, passando por baixo (90°)
    const below = `${Math.floor(700 / 35)},${Math.floor((700 + 140) / 35)}`
    expect(c.explored?.p1?.[below]).toBe(1)
  })
  it('cobrir com a névoa apaga o explorado ali; o pincel liga a névoa', () => {
    let c = newCampaign('x')
    c = reduce(c, { type: 'scene/patch', patch: { vision: true } })
    c = reduce(c, { type: 'token/upsert', token: { ...newToken('Ayla', 105, 105), controlledBy: ['p1'], facing: 0, vision: { angle: 60, range: 6 } } })
    const ahead = `${Math.floor(245 / 35)},${Math.floor(105 / 35)}`
    expect(c.explored?.p1?.[ahead]).toBe(1)
    expect(c.fog.enabled).toBe(false)
    c = reduce(c, { type: 'fog/op', op: { mode: 'hide', kind: 'rect', points: [200, 50, 300, 160] } })
    expect(c.fog.enabled).toBe(true)
    expect(c.explored?.p1?.[ahead]).toBeUndefined()
  })
})

import { POWERS, SPELLS, powerTag } from './catalog'
describe('listas do livro', () => {
  it('magias e poderes gerais com os dados de referência', () => {
    expect(SPELLS.length).toBe(256)
    expect(SPELLS.every((s) => s.circle >= 1 && s.circle <= 5 && s.school && s.exec && s.trad)).toBe(true)
    expect(SPELLS.find((s) => s.name === 'Bola de Fogo')).toEqual({ name: 'Bola de Fogo', trad: 'Arcana', circle: 2, school: 'Evocação', exec: 'Padrão', book: '' })
    expect(SPELLS.find((s) => s.name === 'Arma Mágica')?.trad).toBe('Arcana e Divina')
    expect(new Set(SPELLS.map((s) => s.name)).size).toBe(SPELLS.length)
    expect(POWERS.length).toBe(165)
    expect(powerTag(POWERS.find((p) => p.name === 'Coragem Total')!)).toBe('Concedido: Guerra, Justiça, Honra, Ambição')
    expect(powerTag(POWERS.find((p) => p.name === 'Magia Ampliada')!)).toBe('Magia: Aprimoramento')
    expect(POWERS.find((p) => p.name === 'Dois como Um')?.book).toBe('A')
  })
})

import { ndValue, pmLimit, restGains, xpFor } from './rules'
describe('descanso, XP e limite de PM', () => {
  it('descanso pela qualidade; cuidados prolongados +1 PV por nível', () => {
    expect(restGains(7, 'normal')).toEqual({ pv: 7, pm: 7 })
    expect(restGains(3, 'ruim')).toEqual({ pv: 1, pm: 1 })
    expect(restGains(3, 'ruim', true)).toEqual({ pv: 4, pm: 1 })
    expect(restGains(4, 'luxuoso', true)).toEqual({ pv: 16, pm: 12 })
    expect(restGains(5, 'confortavel')).toEqual({ pv: 10, pm: 10 })
    expect(restGains(1, 'ruim')).toEqual({ pv: 1, pm: 1 }) // nunca menos de 1
  })
  it('XP: ND × 1.000 (frações valem); limite de PM é o nível, mas o custo básico sempre pode', () => {
    expect([ndValue('1/4'), ndValue('1/2'), ndValue('5'), ndValue(''), ndValue('2,5')]).toEqual([0.25, 0.5, 5, 0, 2.5])
    expect(xpFor([5])).toBe(5000)
    expect(xpFor([0.25, 0.5, 1])).toBe(1750)
    expect(pmLimit(3, 1)).toBe(3)
    expect(pmLimit(3, 6)).toBe(6)
  })
  it('ficha de ameaça não vai para os jogadores', () => {
    let c = newCampaign('x')
    const t = { ...newToken('Ogro', 0, 0), threat: { nd: '5', defense: 18, fort: 10, ref: 2, will: 3, rd: 0, speed: '9 m', attacks: [], notes: 'segredo' } }
    c = reduce(c, { type: 'token/upsert', token: t })
    expect(viewFor(c, 'p1').tokens[t.id].threat).toBeUndefined()
    expect(c.tokens[t.id].threat?.nd).toBe('5')
  })
})

import { CLASS_TABLE } from './rules'
describe('tabelas das classes', () => {
  it('20 níveis por classe, com as linhas do livro', () => {
    expect(Object.keys(CLASS_TABLE)).toHaveLength(14)
    expect(CLASS_TABLE.Ladino[19]).toBe('A pessoa certa para o trabalho, poder de ladino')
    expect(CLASS_TABLE.Paladino[0]).toBe('Abençoado, código do herói, golpe divino (+1d8)')
    expect(CLASS_TABLE.Nobre[6]).toBe('Poder de nobre')
    for (const rows of Object.values(CLASS_TABLE)) expect(rows).toHaveLength(20)
    expect(CLASS_TABLE.Arcanista[4]).toBe('Magias (2º círculo), poder de arcanista')
    expect(CLASS_TABLE.Arcanista[1]).toBe('Poder de arcanista')
    expect(CLASS_TABLE.Bárbaro[10]).toBe('Fúria +4, poder de bárbaro, redução de dano 6')
    expect(CLASS_TABLE.Druida[0]).toBe('Devoto, empatia selvagem, magias (1º círculo)')
    expect(CLASS_TABLE.Inventor[19]).toBe('Obra-prima, poder de inventor')
  })
})

import { ORIGIN_BENEFITS, changeOrigin, toggleOriginBenefit } from './rules'
describe('benefícios de origem', () => {
  it('dois à escolha: perícia vira treinada, poder entra na ficha; trocar de origem desfaz', () => {
    expect(Object.keys(ORIGIN_BENEFITS)).toHaveLength(35)
    let ch = { ...newCharacter('Pivas', 'p1') }
    ch = { ...ch, ...changeOrigin(ch, 'Eremita') }
    expect(ch.originChoice).toBe(true)
    ch = { ...ch, ...toggleOriginBenefit(ch, 'pericia', 'Religião') }
    ch = { ...ch, ...toggleOriginBenefit(ch, 'poder', 'Busca Interior') }
    expect(ch.skills.Religião.trained).toBe(true)
    expect(ch.powers.map((p) => [p.name, p.tag])).toEqual([['Busca Interior', 'Origem: Eremita']])
    expect(ch.originChoice).toBeUndefined()
    expect(toggleOriginBenefit(ch, 'pericia', 'Misticismo')).toEqual({}) // já tem dois
    ch = { ...ch, ...toggleOriginBenefit(ch, 'poder', 'Busca Interior') } // desmarca
    expect(ch.powers).toHaveLength(0)
    ch = { ...ch, ...toggleOriginBenefit(ch, 'poder', 'Lobo Solitário') }
    ch = { ...ch, ...changeOrigin(ch, 'Minerador') }
    expect(ch.skills.Religião.trained).toBe(false)
    expect(ch.powers).toHaveLength(0)
    ch = { ...ch, ...toggleOriginBenefit(ch, 'pericia', 'Ofício (minerador)') }
    expect([ch.skills.Ofício.trained, ch.craftName]).toEqual([true, 'minerador'])
    const sold = { ...newCharacter('X', 'p1'), origin: 'Soldado' }
    expect(toggleOriginBenefit(sold, 'poder', 'um poder de combate a sua escolha').powers?.[0].name).toBe('Poder de combate (escolha qual)')
  })
})

import { sizeRule } from './rules'
describe('tamanho (Tabela 1-21)', () => {
  it('Furtividade e manobras pelo tamanho; token ligado ocupa o espaço da categoria', () => {
    let c = newCampaign('x')
    const ch = { ...newCharacter('Hynne', 'p1'), size: 'Pequeno' }
    c = reduce(c, { type: 'char/upsert', char: ch })
    const t = { ...newToken('Hynne', 0, 0), characterId: ch.id }
    c = reduce(c, { type: 'token/upsert', token: t })
    expect(skillBonus(c.characters[ch.id], 'Furtividade') - skillBonus({ ...c.characters[ch.id], size: 'Médio' }, 'Furtividade')).toBe(2)
    expect(sizeRule(c.characters[ch.id]).maneuver).toBe(-2)
    c = reduce(c, { type: 'char/patch', id: ch.id, patch: { size: 'Enorme' } })
    expect(c.tokens[t.id].size).toBe(3)
    expect(sizeRule(c.characters[ch.id])).toEqual({ squares: 3, stealth: -5, maneuver: 5 })
  })
})

describe('mira de ataque', () => {
  const g = { ...newCampaign('x').scene.grid, type: 'square' as const, size: 50, offsetX: 0, offsetY: 0, meters: 1.5 }
  const tok = (id: string, cx: number, cy: number, extra = {}) => ({ ...newToken(id, cx * 50 + 25, cy * 50 + 25), id, ...extra })
  const atk = (range: string, skill = 'Luta') => ({ id: 'a', name: 'Arma', skill, bonus: 0, damage: '1d6', crit: 20, mult: 2, type: '', range })
  const hero = tok('h', 0, 0, { controlledBy: ['p1'] })
  const at = (a: ReturnType<typeof atk>, to: ReturnType<typeof tok>, walls: number[][] = [], more: ReturnType<typeof tok>[] = []) =>
    aimAt({ grid: g, walls, tokens: [hero, to, ...more], characters: {} }, a, hero, to)

  it('lê o alcance escrito na ficha', () => {
    expect(reachOf(atk('corpo a corpo'))).toEqual({ ranged: false, m: 1.5 })
    expect(reachOf(atk('alongada'))).toEqual({ ranged: false, m: 3 })
    expect(reachOf(atk('curto', 'Pontaria'))).toEqual({ ranged: true, m: 9 })
    expect(reachOf(atk('Médio', 'Pontaria'))).toEqual({ ranged: true, m: 30 })
    expect(reachOf(atk('12m', 'Pontaria'))).toEqual({ ranged: true, m: 12 })
    expect(reachOf(atk('', 'Pontaria'))).toEqual({ ranged: true, m: undefined })
  })
  it('corpo a corpo só alcança o vizinho (diagonal também)', () => {
    expect(at(atk('corpo a corpo'), tok('o', 1, 1)).out).toBe(false)
    const far = at(atk('corpo a corpo'), tok('o', 2, 0))
    expect(far.out).toBe(true)
    expect(aimProblem(far, 'Orc', 'Espada')).toContain('3 m')
  })
  it('à distância: até o dobro com −5, e −5 contra alvo em corpo a corpo', () => {
    expect(aimMods(at(atk('curto', 'Pontaria'), tok('o', 10, 0)))).toMatchObject({ atk: -5 }) // 15 m
    expect(at(atk('curto', 'Pontaria'), tok('o', 13, 0)).out).toBe(true) // 19,5 m
    expect(at(atk('curto', 'Pontaria'), tok('o', 4, 0), [], [tok('ally', 5, 0, { controlledBy: ['p2'] })]).engaged).toBe(true)
    expect(at(atk('curto', 'Pontaria'), tok('o', 4, 0)).engaged).toBe(false)
  })
  it('criatura no caminho dá cobertura; parede inteira impede', () => {
    expect(at(atk('curto', 'Pontaria'), tok('o', 4, 0), [], [tok('x', 2, 0)]).cover).toBe(true)
    expect(at(atk('curto', 'Pontaria'), tok('o', 4, 0), [], [tok('x', 2, 3)]).cover).toBe(false)
    const wall = at(atk('curto', 'Pontaria'), tok('o', 4, 0), [[100, -500, 100, 500]])
    expect(wall.total).toBe(true)
    expect(aimProblem(wall, 'Orc', 'Arco')).toContain('parede')
    expect(at(atk('curto', 'Pontaria'), tok('o', 4, 0), [[100, 10, 100, 500]]).cover).toBe(true) // meia parede
  })
  it('flanquear: aliado do lado oposto, só corpo a corpo', () => {
    const orc = tok('o', 1, 0)
    const ally = (cx: number, cy: number) => tok('al', cx, cy, { controlledBy: ['p2'] })
    const flank = (a: ReturnType<typeof atk>, cx: number, cy: number, noFlank = false) =>
      aimAt({ grid: g, walls: [], tokens: [hero, orc, ally(cx, cy)], characters: {}, noFlank }, a, hero, orc).flank
    expect(flank(atk('corpo a corpo'), 2, 0)).toBe(true) // herói à esquerda, aliado à direita
    expect(flank(atk('corpo a corpo'), 1, 1)).toBe(false) // aliado embaixo: não é o lado oposto
    expect(flank(atk('corpo a corpo'), 2, 1)).toBe(false) // diagonal de baixo: também não
    expect(flank(atk('curto', 'Pontaria'), 2, 0)).toBe(false) // à distância não flanqueia
    expect(flank(atk('corpo a corpo'), 2, 0, true)).toBe(false) // regra desligada
    const diag = aimAt({ grid: g, walls: [], tokens: [hero, tok('o', 1, 1), ally(2, 2)], characters: {} }, atk('corpo a corpo'), hero, tok('o', 1, 1))
    expect(diag.flank).toBe(true) // cantos opostos
    expect(aimMods(diag)).toMatchObject({ atk: 2 })
  })
  it('terreno de cobertura no caminho dá +5; embaixo do alvo não conta', () => {
    const o = tok('o', 4, 0)
    const cov = (key: string) => aimAt({ grid: g, walls: [], tokens: [hero, o], characters: {}, terrain: { [key]: 'cobertura' } }, atk('curto', 'Pontaria'), hero, o)
    expect(cov('2,0').cover).toBe(true)
    expect(cov('4,0').cover).toBe(false)
    expect(aimAt({ grid: g, walls: [], tokens: [hero, o], characters: {}, terrain: { '2,0': 'cobertura' }, noCover: true }, atk('curto', 'Pontaria'), hero, o).cover).toBe(false)
  })
  it('terreno acompanha o mapa aumentado', () => {
    let c = newCampaign('T')
    c = reduce(c, { type: 'scene/patch', patch: { grid: { ...c.scene.grid, offsetX: 0, offsetY: 0 }, terrain: { '1,1': 'agua' } } })
    expect(Object.keys(reduce(c, { type: 'scene/rescale', k: 2 }).scene.terrain!).sort()).toEqual(['2,2', '2,3', '3,2', '3,3'])
    expect(reduce(c, { type: 'scene/rescale', k: 0.5 }).scene.terrain).toEqual({ '0,0': 'agua' })
  })
  it('régua: terreno difícil e água custam o dobro', () => {
    const line = [25, 25, 25 + 4 * 50, 25] // 4 quadrados para a direita
    expect(terrainExtra(g, line, { '2,0': 'dificil', '3,0': 'agua', '9,9': 'dificil' })).toBe(2)
    expect(terrainExtra(g, line, { '0,0': 'dificil', '2,0': 'cobertura' })).toBe(0) // o quadrado de partida e a cobertura não contam
  })
})
