import { describe, expect, it } from 'vitest'
import { canSpend, convert, execOf, movesLeft, refreshTurn, spend } from './actions'
import { reduce } from './reducer'
import { newCampaign, newCharacter, newToken } from './rules'

describe('ações do turno', () => {
  it('cada tipo gasta uma vez; livre não gasta', () => {
    let t = spend({}, 'padrao')!
    expect(canSpend(t, 'padrao')).toBe(false)
    expect(canSpend(t, 'movimento')).toBe(true)
    t = spend(t, 'movimento')!
    expect(canSpend(t, 'movimento')).toBe(false)
    expect(spend(t, 'livre')).toEqual(t)
    expect(canSpend(t, 'reacao')).toBe(true)
  })

  it('ação completa gasta padrão e movimento', () => {
    const t = spend({}, 'completa')!
    expect(canSpend(t, 'padrao')).toBe(false)
    expect(canSpend(t, 'movimento')).toBe(false)
    expect(spend(spend({}, 'movimento')!, 'completa')).toBeNull()
  })

  it('trocar a padrão por um segundo movimento', () => {
    const t = convert({ move: 1 })!
    expect(t.std).toBe(true)
    expect(movesLeft(t)).toBe(1)
    expect(convert(t)).toBeNull()
  })

  it('lê a execução escrita na ficha', () => {
    expect(['Padrão', 'movimento', 'Completa', 'Reação', 'Livre', '', 'ver texto'].map((x) => execOf(x))).toEqual(['padrao', 'movimento', 'completa', 'reacao', 'livre', 'padrao', 'padrao'])
  })

  it('na vez do token as ações da ficha voltam', () => {
    const c = newCampaign('t')
    const ch = { ...newCharacter('A'), turn: { std: true, move: 1 } }
    const tok = { ...newToken('A', 0, 0), characterId: ch.id }
    c.characters[ch.id] = ch
    c.tokens[tok.id] = tok
    expect(refreshTurn(c, tok.id).characters[ch.id].turn).toBeUndefined()
    const n = reduce(c, { type: 'init/set', initiative: { entries: [{ id: 'i1', name: 'A', value: 10, tokenId: tok.id }], turn: 0, round: 1 } })
    expect(n.characters[ch.id].turn).toBeUndefined()
  })
})
