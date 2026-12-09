import { describe, expect, it } from 'vitest'
import { isFormula, roll } from './dice'
import { applyPatches, diff } from './diff'
import { GM, allowed, reduce, viewFor } from './reducer'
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
