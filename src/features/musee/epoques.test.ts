import { describe, expect, it } from 'vitest'
import { ANNEES, DEBUT, FIN } from './data/stops'
import { EPOQUES, epoqueDe } from './epoques'

describe('les époques du musée', () => {
  it('couvrent de 2006 à 2046 sans trou ni chevauchement', () => {
    expect(EPOQUES[0].debut).toBe(DEBUT)
    expect(EPOQUES[EPOQUES.length - 1].fin).toBe(FIN)
    for (let i = 1; i < EPOQUES.length; i++) expect(EPOQUES[i].debut).toBe(EPOQUES[i - 1].fin + 1)
  })

  it('rangent chaque année dans une seule époque, la bonne', () => {
    for (let annee = DEBUT; annee <= FIN; annee++) {
      const epoque = epoqueDe(annee)
      expect(annee).toBeGreaterThanOrEqual(epoque.debut)
      expect(annee).toBeLessThanOrEqual(epoque.fin)
    }
    expect(epoqueDe(2008).cle).toBe('archives')
    expect(epoqueDe(2019).cle).toBe('cosmos')
    expect(epoqueDe(2026).cle).toBe('reparation')
    expect(epoqueDe(2046).cle).toBe('futur')
  })

  it('ne changent d’ambiance qu’au milieu du trajet entre deux années', () => {
    expect(epoqueDe(2014.4).cle).toBe('archives')
    expect(epoqueDe(2014.6).cle).toBe('cosmos')
  })

  it('restent sur la première et la dernière époque hors du parcours', () => {
    expect(epoqueDe(1990).cle).toBe('archives')
    expect(epoqueDe(2100).cle).toBe('futur')
  })

  it('contiennent toutes au moins une station du musée', () => {
    for (const epoque of EPOQUES) {
      expect(ANNEES.some((annee) => annee >= epoque.debut && annee <= epoque.fin), epoque.nom).toBe(true)
    }
  })

  it('gardent un fond très sombre et un air qui leur est propre', () => {
    const fonds = new Set(EPOQUES.map((epoque) => epoque.fond))
    const couleurs = new Set(EPOQUES.flatMap((epoque) => [epoque.accent, epoque.second]))
    expect(fonds.size).toBe(EPOQUES.length)
    // Deux couleurs par époque, et aucune n'est reprise ailleurs.
    expect(couleurs.size).toBe(EPOQUES.length * 2)
    for (const epoque of EPOQUES) {
      // Chaque composante du fond reste sous 0x20 : le texte clair doit rester lisible par-dessus.
      const composantes = [1, 3, 5].map((i) => parseInt(epoque.fond.slice(i, i + 2), 16))
      for (const c of composantes) expect(c).toBeLessThan(0x20)
    }
  })
})
