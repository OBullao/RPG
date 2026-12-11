import { describe, expect, it } from 'vitest'
import { equipPatch, itemsPatch, reconcile } from './equip'
import { defense, newCharacter } from './rules'
import type { Character, Item } from './types'

const item = (p: Partial<Item>): Item => ({ id: 'it_' + Math.random().toString(36).slice(2), name: 'x', qty: 1, slots: 1, notes: '', ...p })
const apply = (ch: Character, p: Partial<Character>) => ({ ...ch, ...p })

describe('equipamentos', () => {
  it('armadura no peito e escudo na mão secundária mudam Defesa e penalidade', () => {
    const couro = item({ name: 'Couro batido', wear: 'peito', def: 3, penalty: 1 })
    const escudo = item({ name: 'Escudo leve', wear: 'mao', def: 1, penalty: 1 })
    let ch: Character = { ...newCharacter('A'), items: [couro, escudo] }
    const base = defense(ch)
    ch = apply(ch, equipPatch(ch, 'peito', couro.id))
    ch = apply(ch, equipPatch(ch, 'maoE', escudo.id))
    expect(defense(ch)).toBe(base + 4)
    expect(ch.armorPenalty).toBe(2)
    expect(ch.armorName).toBe('Couro batido')
    expect(ch.shieldName).toBe('Escudo leve')
  })

  it('arma empunhada vira ataque, e some ao tirar', () => {
    const espada = item({ name: 'Espada longa', wear: 'mao', damage: '1d8' })
    let ch: Character = { ...newCharacter('A'), items: [espada] }
    ch = apply(ch, equipPatch(ch, 'maoD', espada.id))
    expect(ch.attacks.map((a) => [a.name, a.damage, a.itemId])).toEqual([['Espada longa', '1d8', espada.id]])
    ch = apply(ch, equipPatch(ch, 'maoD'))
    expect(ch.attacks).toEqual([])
  })

  it('item apagado da mochila sai do corpo', () => {
    const elmo = item({ name: 'Elmo', wear: 'cabeca', def: 1 })
    let ch: Character = { ...newCharacter('A'), items: [elmo] }
    ch = apply(ch, equipPatch(ch, 'cabeca', elmo.id))
    expect(ch.armorBonus).toBe(1)
    ch = apply(ch, itemsPatch(ch, []))
    expect(ch.equip).toEqual({})
    expect(ch.armorBonus).toBe(0)
  })

  it('armadura digitada à mão vira item vestido na primeira vez', () => {
    const ch: Character = { ...newCharacter('A'), armorName: 'Cota de malha', armorBonus: 5, armorPenalty: 2 }
    const bota = item({ name: 'Botas', wear: 'pes' })
    const p = equipPatch({ ...ch, items: [bota] }, 'pes', bota.id)
    const n = apply({ ...ch, items: [bota] }, p)
    expect(n.items.map((x) => x.name)).toEqual(['Botas', 'Cota de malha'])
    expect(n.armorBonus).toBe(5)
    expect(n.armorPenalty).toBe(2)
  })

  it('um item ocupa um quadrado só', () => {
    const adaga = item({ name: 'Adaga', wear: 'mao', damage: '1d4' })
    let ch: Character = { ...newCharacter('A'), items: [adaga] }
    ch = apply(ch, equipPatch(ch, 'maoD', adaga.id))
    ch = apply(ch, equipPatch(ch, 'maoE', adaga.id))
    expect(ch.equip).toEqual({ maoE: adaga.id })
    expect(reconcile(ch).attacks).toHaveLength(1)
  })
})
