import { describe, expect, it } from 'vitest'
import { FAMILLES, PIECES, type Famille } from './pieces'
import { anchorId, ANNEES, anneeA, DEBUT, FIN, MAINTENANT, PRESENT, SORTIE, SOUVENIRS, stationDe, stationDemandee, stopIndex, STOPS, typo } from './stops'

describe('une station demandée dans l’adresse (les liens du serveur MCP)', () => {
  it('donne le rang de la station, pour une pièce comme pour le présent ou la sortie', () => {
    expect(stationDemandee('?sansintro&station=philae')).toBe(stopIndex('philae'))
    expect(stationDemandee('?station=present')).toBe(PRESENT)
    expect(stationDemandee('?station=sortie')).toBe(SORTIE)
    for (const piece of PIECES) expect(stationDemandee(`?station=${piece.id}`)).toBeGreaterThan(0)
  })

  it('ne donne rien sans station, pour une station inconnue, ou pour l’entrée où l’on est déjà', () => {
    expect(stationDemandee('')).toBeNull()
    expect(stationDemandee('?station=')).toBeNull()
    expect(stationDemandee('?station=atlantide')).toBeNull()
    expect(stationDemandee('?station=seuil')).toBeNull()
    expect(stationDemandee('?station=<script>')).toBeNull()
  })
})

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
    // La dernière archive est juste avant le présent, quelle qu'elle soit.
    expect(stopIndex(STOPS[PRESENT - 1].key)).toBe(PRESENT - 1)
    expect(stopIndex('fusion')).toBe(STOPS.findIndex((stop) => stop.key === 'fusion'))
    expect(stopIndex('inconnu')).toBe(-1)
    expect(anchorId(STOPS[PRESENT])).toBe('present')
    expect(anchorId(STOPS[1])).toBe(`piece-${STOPS[1].key}`)
  })
})

describe('le temps le long du parcours', () => {
  it('va de 2006 à 2046 sans jamais reculer, avec le présent en 2026', () => {
    expect(ANNEES).toHaveLength(STOPS.length)
    expect(ANNEES[0]).toBe(DEBUT)
    expect(ANNEES[PRESENT]).toBe(MAINTENANT)
    expect(ANNEES[SORTIE]).toBe(FIN)
    for (let k = 1; k < ANNEES.length; k++) expect(ANNEES[k]).toBeGreaterThanOrEqual(ANNEES[k - 1])
  })

  it('donne l’année de la station quand on y est, et une année intermédiaire en chemin', () => {
    ANNEES.forEach((annee, k) => expect(anneeA(k)).toBe(annee))
    expect(anneeA(0.5)).toBe((ANNEES[0] + ANNEES[1]) / 2)
    expect(anneeA(PRESENT + 0.25)).toBeCloseTo(MAINTENANT + (ANNEES[PRESENT + 1] - MAINTENANT) / 4, 6)
  })

  it('reste entre 2006 et 2046 quand on sort du parcours', () => {
    expect(anneeA(-3)).toBe(DEBUT)
    expect(anneeA(99)).toBe(FIN)
  })

  it('retrouve où se trouve une année sur le parcours', () => {
    expect(stationDe(DEBUT)).toBe(0)
    // 2026 commence à la première station de cette année : une archive de 2026 s'il y en a, sinon le présent.
    expect(stationDe(MAINTENANT)).toBe(ANNEES.indexOf(MAINTENANT))
    expect(stationDe(MAINTENANT)).toBeLessThanOrEqual(PRESENT)
    // Une année sans station tombe entre les deux stations qui l'encadrent, à proportion du temps écoulé.
    const k = ANNEES.findIndex((annee, i) => i > 0 && annee - ANNEES[i - 1] >= 2)
    expect(k).toBeGreaterThan(0)
    const [avant, apres] = [ANNEES[k - 1], ANNEES[k]]
    expect(stationDe(avant + 1)).toBeCloseTo(k - 1 + 1 / (apres - avant), 6)
    expect(stationDe(1990)).toBe(0)
    expect(stationDe(2100)).toBe(STOPS.length - 1)
    // Aller et retour : chaque année de la frise retombe sur elle-même.
    for (let annee = DEBUT; annee <= FIN; annee++) expect(anneeA(stationDe(annee))).toBeCloseTo(annee, 6)
  })
})

describe('les pièces', () => {
  it('ont chacune un identifiant et une sculpture à elles', () => {
    expect(new Set(PIECES.map((piece) => piece.id)).size).toBe(PIECES.length)
    expect(new Set(PIECES.map((piece) => piece.sculpture)).size).toBe(PIECES.length)
  })

  it('couvrent les cinq familles de réussites que cite le sujet', () => {
    const familles = Object.keys(FAMILLES) as Famille[]
    expect(familles).toHaveLength(5)
    for (const famille of familles) {
      expect(PIECES.filter((piece) => piece.famille === famille).length, FAMILLES[famille]).toBeGreaterThan(0)
    }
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
