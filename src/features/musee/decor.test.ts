import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { STOPS } from './data/stops'
import { planDuDecor, tronconDe } from './decor'
import { EPOQUES } from './epoques'
import { LONGUEUR, placeDe, poseA } from './voie'

// La distance d'un point à la voie : le plus proche des points de la voie, pris tous les 25 centimètres.
const point = new Vector3()
const direction = new Vector3()
function versLaVoie(cible: Vector3) {
  let ecart = Infinity
  let ou = 0
  for (let d = 0; d <= LONGUEUR; d += 0.25) {
    poseA(d, point, direction)
    const e = Math.hypot(point.x - cible.x, point.z - cible.z)
    if (e < ecart) [ecart, ou] = [e, d]
  }
  return { ecart, ou }
}

describe('le plan du décor', () => {
  it('pose du décor dans chaque époque, avec ses modèles à elle', () => {
    for (const epoque of EPOQUES) {
      const poses = planDuDecor(epoque)
      const noms = new Set(epoque.decor.modeles.map((modele) => modele.nom))
      expect(poses.length, epoque.nom).toBeGreaterThan(4)
      for (const pose of poses) expect(noms.has(pose.modele)).toBe(true)
      // Tous les modèles au sol de l'époque servent au moins une fois.
      for (const modele of epoque.decor.modeles) expect(poses.some((pose) => pose.modele === modele.nom), modele.nom).toBe(true)
    }
  })

  it('découpe la voie en tronçons qui se suivent sans trou, du début à la fin', () => {
    const troncons = EPOQUES.map(tronconDe)
    expect(troncons[0][0]).toBe(0)
    expect(troncons[troncons.length - 1][1]).toBe(LONGUEUR)
    for (let i = 1; i < troncons.length; i++) expect(troncons[i][0]).toBeCloseTo(troncons[i - 1][1], 6)
    for (const [debut, fin] of troncons) expect(fin - debut).toBeGreaterThan(20)
  })

  it('reste dans le tronçon de voie de son époque', () => {
    for (const epoque of EPOQUES) {
      const [debut, fin] = tronconDe(epoque)
      for (const pose of planDuDecor(epoque)) {
        const { ou } = versLaVoie(pose.position)
        // Un virage peut rapprocher un modèle d'un autre point de la voie : on tolère une quinzaine de mètres.
        expect(ou).toBeGreaterThanOrEqual(debut - 15)
        expect(ou).toBeLessThanOrEqual(fin + 15)
      }
    }
  })

  it('ne pose rien sur les rails ni tout contre l’embarcation', () => {
    for (const epoque of EPOQUES) {
      for (const pose of planDuDecor(epoque).filter((p) => !p.vol)) {
        expect(versLaVoie(pose.position).ecart, `${epoque.cle} ${pose.modele}`).toBeGreaterThan(4.5)
      }
    }
  })

  it('laisse les pièces du musée dégagées', () => {
    const pieces = STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index).position : null)).filter((p): p is Vector3 => p !== null)
    for (const epoque of EPOQUES) {
      for (const pose of planDuDecor(epoque).filter((p) => !p.vol)) {
        for (const piece of pieces) {
          expect(Math.hypot(piece.x - pose.position.x, piece.z - pose.position.z), `${epoque.cle} ${pose.modele}`).toBeGreaterThan(3.5)
        }
      }
    }
  })

  it('ne répète jamais le même modèle deux fois de suite au sol', () => {
    for (const epoque of EPOQUES) {
      const auSol = planDuDecor(epoque).filter((pose) => !pose.vol)
      for (let i = 1; i < auSol.length; i++) expect(auSol[i].modele).not.toBe(auSol[i - 1].modele)
    }
  })

  it('fait flotter les lanternes au-dessus de la voie, jamais au sol', () => {
    const futur = EPOQUES[EPOQUES.length - 1]
    const lanternes = planDuDecor(futur).filter((pose) => pose.vol)
    expect(lanternes.length).toBeGreaterThan(10)
    for (const lanterne of lanternes) {
      expect(lanterne.modele).toBe('prop_lanterne')
      const { ou } = versLaVoie(lanterne.position)
      poseA(ou, point, direction)
      expect(lanterne.position.y - point.y).toBeGreaterThan(3)
    }
  })

  it('ne fait passer aucune lanterne dans le visage du visiteur', () => {
    const futur = EPOQUES[EPOQUES.length - 1]
    for (const lanterne of planDuDecor(futur).filter((pose) => pose.vol)) {
      // Au moins trois mètres sur le côté de la voie, et pas plus grosse qu'une personne.
      expect(versLaVoie(lanterne.position).ecart).toBeGreaterThan(3)
      expect(lanterne.echelle).toBeLessThanOrEqual(1.3)
    }
  })

  it('ne fait flotter aucune lanterne devant une pièce du musée', () => {
    const pieces = STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index).position : null)).filter((p): p is Vector3 => p !== null)
    const futur = EPOQUES[EPOQUES.length - 1]
    const lanternes = planDuDecor(futur).filter((pose) => pose.vol)
    for (const lanterne of lanternes) {
      for (const piece of pieces) expect(Math.hypot(piece.x - lanterne.position.x, piece.z - lanterne.position.z)).toBeGreaterThan(6)
    }
    // Les écarter des pièces n'en retire aucune.
    expect(lanternes).toHaveLength(26)
  })

  it('donne le même décor à chaque visite, et un décor plus léger en mode sobre', () => {
    const epoque = EPOQUES[2]
    expect(planDuDecor(epoque).map((p) => p.position.toArray())).toEqual(planDuDecor(epoque).map((p) => p.position.toArray()))
    expect(planDuDecor(epoque, 0.5).length).toBeLessThan(planDuDecor(epoque).length)
  })
})
