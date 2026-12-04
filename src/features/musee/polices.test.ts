import { describe, expect, it } from 'vitest'
import { ereTypo, FIN_DES_PIXELS } from './polices'

// La police de chaque année : rétro au début du parcours, futuriste à la fin.
describe('la police qui suit le temps', () => {
  it('donne les gros pixels aux premières années, la serif jusqu’au présent, le futur ensuite', () => {
    expect(ereTypo(2006)).toBe('pixel')
    expect(ereTypo(FIN_DES_PIXELS)).toBe('pixel')
    expect(ereTypo(FIN_DES_PIXELS + 1)).toBe('papier')
    expect(ereTypo(2026)).toBe('papier')
    expect(ereTypo(2027)).toBe('futur')
    expect(ereTypo(2046)).toBe('futur')
  })

  it('ne revient jamais en arrière quand les années avancent', () => {
    const ordre = ['pixel', 'papier', 'futur']
    const eres = Array.from({ length: 41 }, (_, i) => ordre.indexOf(ereTypo(2006 + i)))
    expect(eres.every((ere, i) => i === 0 || ere >= eres[i - 1])).toBe(true)
  })
})
