import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { ANNEES, DEBUT, FIN, MAINTENANT, STOPS } from './data/stops'
import { construirePortiques } from './portiques'
import { DISTANCES, LONGUEUR, poseA } from './voie'

const portiques = construirePortiques()
const complet = (morceaux: boolean[]) => morceaux.every(Boolean)

describe('les portiques des années', () => {
  it('sont un par année, de 2006 à 2046, dans l’ordre de la voie', () => {
    expect(portiques.map((p) => p.annee)).toEqual(Array.from({ length: FIN - DEBUT + 1 }, (_, i) => DEBUT + i))
    // Chacun est plus loin que le précédent le long de la voie (le dernier partage son année avec la sortie).
    const point = new Vector3()
    const direction = new Vector3()
    const distance = (cible: Vector3) => {
      let meilleure = 0
      let ecart = Infinity
      for (let d = 0; d <= LONGUEUR; d += 0.25) {
        poseA(d, point, direction)
        const e = point.distanceToSquared(cible)
        if (e < ecart) [ecart, meilleure] = [e, d]
      }
      return meilleure
    }
    const le_long = portiques.map((p) => distance(p.position))
    for (let i = 1; i < le_long.length; i++) expect(le_long[i]).toBeGreaterThan(le_long[i - 1])
  })

  it('sont posés sur la voie, juste avant la station de leur année', () => {
    const station = new Vector3()
    const direction = new Vector3()
    STOPS.forEach((stop, index) => {
      if (stop.kind !== 'piece') return
      const portique = portiques.find((p) => p.annee === stop.piece.year)
      if (!portique) throw new Error(`pas de portique pour ${stop.piece.year}`)
      // Deux pièces peuvent partager une année : le portique est devant la première.
      if (ANNEES.indexOf(stop.piece.year) !== index) return
      poseA(DISTANCES[index], station, direction)
      const ecart = station.clone().sub(portique.position)
      expect(ecart.length()).toBeGreaterThan(1)
      expect(ecart.length()).toBeLessThan(2.5)
      // « Avant » : la station est devant le portique, dans le sens de la marche.
      expect(ecart.dot(direction)).toBeGreaterThan(0)
    })
  })

  it('brillent plus aux années des stations, et restent entiers', () => {
    const majeurs = portiques.filter((p) => p.majeur)
    expect(majeurs.map((p) => p.annee)).toEqual([...new Set(ANNEES)])
    for (const p of majeurs) {
      const voisin = portiques.find((q) => !q.majeur && Math.abs(q.annee - p.annee) === 1)
      if (voisin && voisin.annee <= MAINTENANT && p.annee <= MAINTENANT) expect(p.eclat).toBeGreaterThan(voisin.eclat)
    }
    // Une station garde sa traverse et son montant gauche : seul le montant côté pièce peut manquer.
    for (const p of majeurs) expect(p.morceaux[0] && p.morceaux[2]).toBe(true)
  })

  it('sont tous entiers dans le passé, et perdent des morceaux dans le futur', () => {
    const passes = portiques.filter((p) => p.annee <= MAINTENANT && !p.majeur)
    const futurs = portiques.filter((p) => p.annee > MAINTENANT && !p.majeur)
    // Dans le passé, le seul morceau qui peut manquer est le montant de droite, retiré juste après une station.
    for (const p of passes) expect(p.morceaux[0] && p.morceaux[2]).toBe(true)
    expect(futurs.some((p) => !complet(p.morceaux))).toBe(true)
    // Et ils ternissent : le dernier portique libre du futur brille moins que le premier du passé.
    expect(futurs[futurs.length - 1].eclat).toBeLessThan(passes[0].eclat)
  })

  it('laissent la vue libre entre le visiteur et la pièce, juste après une station', () => {
    STOPS.forEach((stop, index) => {
      if (stop.kind !== 'piece') return
      const suivant = portiques.find((p) => !p.majeur && p.annee === stop.piece.year + 1)
      if (!suivant) return
      const station = new Vector3()
      poseA(DISTANCES[index], station, new Vector3())
      if (suivant.position.distanceTo(station) < 4.5) expect(suivant.morceaux[1]).toBe(false)
    })
  })

  it('donnent le même décor à chaque visite', () => {
    const encore = construirePortiques()
    expect(encore.map((p) => p.morceaux)).toEqual(portiques.map((p) => p.morceaux))
  })
})
