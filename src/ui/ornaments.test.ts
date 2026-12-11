import { describe, expect, it } from 'vitest'
import { CLASSES } from '../core/rules'
import { CLASS_THEME, ornament, spriteProblems, themeOf, type Theme } from './ornaments'

describe('ornamentos da ficha', () => {
  it('toda arte é retangular e só usa cores da paleta', () => {
    expect(spriteProblems()).toEqual([])
  })
  it('classe escrita à mão acha o tema', () => {
    expect(themeOf('ladino')).toBe('sombra')
    expect(themeOf('Clerigo / Paladino')).toBe('clerigo')
    expect(themeOf('multiclasse')).toBe('ferro')
    expect(themeOf(undefined)).toBe('ferro')
  })
  it('toda classe tem um tema, e todo tema gera a moldura', () => {
    for (const k of Object.keys(CLASSES)) expect(CLASS_THEME[k], k).toBeTruthy()
    for (const t of new Set<Theme>(['ferro', ...Object.values(CLASS_THEME)])) {
      const o = ornament(t)
      expect(o.corner.startsWith('url("data:image/svg+xml,')).toBe(true)
      expect(o.edgeW).toBeGreaterThan(0)
    }
  })
})
