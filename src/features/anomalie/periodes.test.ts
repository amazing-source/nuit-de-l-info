import { describe, expect, it } from 'vitest'
import { PIECES } from '../musee/data/pieces'
import { etiquette, memoiresDe, PERIODES } from './periodes'

describe('le rail du temps', () => {
  it('couvre 2006 à 2046 en six étapes, sans trou', () => {
    expect(PERIODES).toHaveLength(6)
    expect(PERIODES[0].debut).toBe(2006)
    expect(PERIODES[PERIODES.length - 1].fin).toBe(2046)
    for (let i = 1; i < PERIODES.length; i++) expect(PERIODES[i].debut).toBe(PERIODES[i - 1].fin + 1)
  })

  it('prend dans chaque étape deux ou trois pièces du musée : réelles jusqu’en 2026, imaginées ensuite, toutes sourcées', () => {
    for (const periode of PERIODES) {
      const memoires = memoiresDe(periode, PIECES)
      expect(memoires.length).toBeGreaterThanOrEqual(2)
      expect(memoires.length).toBeLessThanOrEqual(3)
      for (const m of memoires) {
        expect(m.annee).toBeGreaterThanOrEqual(periode.debut)
        expect(m.annee).toBeLessThanOrEqual(periode.fin)
        expect(m.reel).toBe(m.annee <= 2026)
        expect(m.source.url).toMatch(/^https?:\/\//)
        expect(m.texte.length).toBeGreaterThan(20)
      }
    }
  })

  it('dit toujours si un souvenir est réel ou imaginé', () => {
    const [archive] = memoiresDe(PERIODES[0], PIECES)
    expect(etiquette(archive)).toBe(`${archive.annee} · Réel`)
    const [souvenir] = memoiresDe(PERIODES[5], PIECES)
    expect(etiquette(souvenir)).toBe(`${souvenir.annee} · Fiction`)
  })
})
