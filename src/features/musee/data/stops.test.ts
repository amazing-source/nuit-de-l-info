import { describe, expect, it } from 'vitest'
import { PIECES } from './pieces'
import { anchorId, PRESENT, SORTIE, SOUVENIRS, stopIndex, STOPS, typo } from './stops'

describe('le parcours du musée', () => {
  it('va du seuil à la sortie en passant une seule fois par le présent', () => {
    expect(STOPS[0].kind).toBe('seuil')
    expect(STOPS[SORTIE].kind).toBe('sortie')
    expect(STOPS[PRESENT].kind).toBe('present')
    expect(STOPS.filter((stop) => stop.kind === 'present')).toHaveLength(1)
    expect(STOPS).toHaveLength(PIECES.length + 3)
  })

  it('range les archives avant le présent et les souvenirs après, par année', () => {
    const annees = (debut: number, fin: number) =>
      STOPS.slice(debut, fin).map((stop) => {
        if (stop.kind !== 'piece') throw new Error(`${stop.key} n’est pas une pièce`)
        return stop.piece
      })
    const archives = annees(1, PRESENT)
    const souvenirs = annees(PRESENT + 1, SORTIE)
    expect(archives.every((piece) => piece.kind === 'archive')).toBe(true)
    expect(souvenirs).toEqual(SOUVENIRS)
    for (const groupe of [archives, souvenirs]) {
      const triees = [...groupe].sort((a, b) => a.year - b.year)
      expect(groupe).toEqual(triees)
    }
  })

  it('retrouve un arrêt par sa clé et lui donne une ancre', () => {
    expect(stopIndex('seuil')).toBe(0)
    expect(stopIndex('present')).toBe(PRESENT)
    expect(stopIndex('fusion')).toBe(PRESENT - 1)
    expect(stopIndex('inconnu')).toBe(-1)
    expect(anchorId(STOPS[PRESENT])).toBe('present')
    expect(anchorId(STOPS[1])).toBe(`piece-${STOPS[1].key}`)
  })
})

describe('les pièces', () => {
  it('ont chacune un identifiant et une sculpture à elles', () => {
    expect(new Set(PIECES.map((piece) => piece.id)).size).toBe(PIECES.length)
    expect(new Set(PIECES.map((piece) => piece.sculpture)).size).toBe(PIECES.length)
  })

  it('ont toutes un titre, un cartel court et une histoire', () => {
    for (const piece of PIECES) {
      expect(piece.title.length).toBeGreaterThan(5)
      expect(piece.cartel.length).toBeGreaterThan(40)
      expect(piece.cartel.length).toBeLessThan(260)
      expect(piece.story.length).toBeGreaterThan(40)
      expect(piece.who.length).toBeGreaterThan(3)
    }
  })

  it('séparent le réel (2006 → 2026, sourcé) de l’imaginé (2027 → 2046, parti d’un fait réel sourcé)', () => {
    for (const piece of PIECES) {
      if (piece.kind === 'archive') {
        expect(piece.year).toBeGreaterThanOrEqual(2006)
        expect(piece.year).toBeLessThanOrEqual(2026)
        expect(piece.source.url).toMatch(/^https:\/\//)
        expect(piece.source.label.length).toBeGreaterThan(2)
      } else {
        expect(piece.year).toBeGreaterThanOrEqual(2027)
        expect(piece.year).toBeLessThanOrEqual(2046)
        expect(piece.seed.text.length).toBeGreaterThan(20)
        expect(piece.seed.source.url).toMatch(/^https:\/\//)
      }
    }
  })
})

describe('la typographie française', () => {
  it('colle la ponctuation haute à son mot par une espace insécable', () => {
    expect(typo('Est-ce possible ? Oui !')).toBe('Est-ce possible\u00a0? Oui\u00a0!')
    expect(typo('Source : LIGO ; ESO')).toBe('Source\u00a0: LIGO\u00a0; ESO')
    expect(typo('« quand ? »')).toBe('«\u00a0quand\u00a0?\u00a0»')
  })

  it('ne coupe pas un nombre de son unité ni de ses milliers', () => {
    expect(typo('28,7 % des fonds')).toBe('28,7\u00a0% des fonds')
    expect(typo('plus de 100 mètres')).toBe('plus de 100\u00a0mètres')
    expect(typo('vingt ans, 20 ans')).toBe('vingt ans, 20\u00a0ans')
    expect(typo('1 400 000 graines')).toBe('1\u202f400\u202f000 graines')
  })

  it('laisse le reste du texte tel quel', () => {
    expect(typo('Rien à changer ici.')).toBe('Rien à changer ici.')
  })
})
