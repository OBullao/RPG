import { describe, expect, it } from 'vitest'
import { condArtProblems, condRuns, condTip } from './condIcons'

describe('ícones de condição', () => {
  it('toda condição do livro tem ícone 10 × 10 com cores válidas', () => {
    expect(condArtProblems()).toEqual([])
  })
  it('o ícone vira retângulos para o mapa e o tooltip traz nome e efeito', () => {
    expect(condRuns('Em chamas').length).toBeGreaterThan(5)
    expect(condTip('Abalado', 2)).toMatch(/^Abalado \(2 rod\.\): /)
  })
})
