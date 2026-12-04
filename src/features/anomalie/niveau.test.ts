import { describe, expect, it } from 'vitest'
import { brouiller, construireNiveau, couper, gabarit, morceaux, type Mesure } from './niveau'
import { memoire } from './test/niveaux'

// Chaque caractère fait la moitié de la taille de la police.
const mesure: Mesure = (texte, taille) => texte.length * taille * 0.5

describe('le texte des cartels', () => {
  it('se coupe mot par mot dans la largeur', () => {
    expect(couper('un deux trois quatre', 50, 10, false, mesure, 5)).toEqual(['un deux', 'trois', 'quatre'])
    expect(couper('', 50, 10, false, mesure, 5)).toEqual([])
    // Un mot plus long que la ligne reste entier.
    expect(couper('anticonstitutionnellement', 20, 10, false, mesure, 3)).toEqual(['anticonstitutionnellement'])
  })

  it('finit par « … » quand il faut plus de lignes que permis', () => {
    expect(couper('un deux trois quatre', 50, 10, false, mesure, 2)).toEqual(['un deux', 'trois…'])
    expect(couper('abcdefghij klm', 50, 10, false, mesure, 1)).toEqual(['abcdefghi…'])
  })

  it('se groupe en morceaux de quelques mots, un par brique', () => {
    expect(morceaux('le petit chat noir dort', 9)).toEqual(['le petit', 'chat noir', 'dort'])
    expect(morceaux('anticonstitutionnellement x', 9)).toEqual(['anticonstitutionnellement', 'x'])
  })

  it('se brouille toujours de la même façon pour une brique, sans une lettre lisible', () => {
    const b = brouiller('Nuit de l’Info', 3)
    expect(Array.from(b)).toHaveLength(14)
    expect(b[4]).toBe(' ')
    expect(b).toBe(brouiller('Nuit de l’Info', 3))
    expect(b).not.toBe(brouiller('Nuit de l’Info', 4))
    expect(/[a-z]/i.test(b)).toBe(false)
  })
})

describe('un niveau', () => {
  const memoires = [memoire('a', true, 2007), { ...memoire('b', false, 2033), texte: 'mot '.repeat(200) }, memoire('c', true, 2012)]

  it('pose les cartels côte à côte sur un grand écran, empilés sur un téléphone', () => {
    expect(gabarit(1440).compact).toBe(false)
    expect(gabarit(390).compact).toBe(true)
    const large = construireNiveau(memoires, 1440, mesure)
    expect(large.cartels.map((c) => c.rect.y)).toEqual([30, 30, 30])
    expect(large.cartels[1].rect.x).toBeGreaterThan(large.cartels[0].rect.x + large.cartels[0].rect.l)
    const etroit = construireNiveau(memoires, 390, mesure)
    expect(etroit.cartels.map((c) => c.rect.x)).toEqual([12, 12, 12])
    expect(etroit.cartels[1].rect.y).toBeGreaterThan(etroit.cartels[0].rect.y + etroit.cartels[0].rect.h)
  })

  it('recouvre chaque morceau de texte d’une brique, dans le cadre de son cartel', () => {
    const n = construireNiveau(memoires, 1440, mesure)
    n.cartels.forEach((c, i) => {
      const siennes = n.briques.filter((br) => br.cartel === i)
      expect(c).toMatchObject({ total: siennes.length, restantes: siennes.length, libere: false })
      for (const br of siennes) {
        expect(br.vivante).toBe(true)
        expect(br.x).toBeGreaterThanOrEqual(c.rect.x)
        expect(br.x + br.l).toBeLessThanOrEqual(c.rect.x + c.rect.l)
        expect(br.y + br.h).toBeLessThanOrEqual(c.rect.y + c.rect.h)
        expect(Array.from(br.brouille)).toHaveLength(Array.from(br.texte).length)
      }
    })
    // L'étiquette dit ce qui est réel et ce qui est imaginé ; le titre se relit en entier.
    expect(n.briques.find((br) => br.cartel === 0)?.texte).toBe('2007 · Réel')
    expect(n.briques.find((br) => br.cartel === 1)?.texte).toBe('2033 · Fiction')
    const titre = n.briques.filter((br) => br.cartel === 0 && br.genre === 'titre').map((br) => br.texte)
    expect(titre.join(' ')).toBe('Titre a')
    // Un long cartel est coupé à cinq lignes.
    const lignes = new Set(n.briques.filter((br) => br.cartel === 1 && br.genre === 'texte').map((br) => br.base))
    expect(lignes.size).toBe(5)
  })
})
