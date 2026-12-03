import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { STOPS } from './data/stops'
import { planDuDecor, tronconDe } from './decor'
import { EPOQUES } from './epoques'
import { distanceDe, LONGUEUR, placeDe, poseA } from './voie'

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

  it('ne fait se chevaucher aucun modèle, même entre deux époques voisines dans un virage', () => {
    const rayons = new Map(EPOQUES.flatMap((epoque) => epoque.decor.modeles.map((modele) => [modele.nom, modele.rayon] as const)))
    const auSol = EPOQUES.flatMap((epoque) => planDuDecor(epoque)).filter((pose) => !pose.vol)
    expect(auSol.length).toBeGreaterThan(25)
    for (let i = 0; i < auSol.length; i++) {
      for (let j = i + 1; j < auSol.length; j++) {
        const [a, b] = [auSol[i], auSol[j]]
        const place = rayons.get(a.modele)! * a.echelle + rayons.get(b.modele)! * b.echelle
        expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z), `${a.modele} et ${b.modele}`).toBeGreaterThan(place + 1)
      }
    }
  })

  it('tient compte de la taille du modèle : un grand reste plus loin de la voie et des pièces', () => {
    const rayons = new Map(EPOQUES.flatMap((epoque) => epoque.decor.modeles.map((modele) => [modele.nom, modele.rayon] as const)))
    const pieces = STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index).position : null)).filter((p): p is Vector3 => p !== null)
    for (const pose of EPOQUES.flatMap((epoque) => planDuDecor(epoque)).filter((p) => !p.vol)) {
      const rayon = rayons.get(pose.modele)! * pose.echelle
      expect(versLaVoie(pose.position).ecart, pose.modele).toBeGreaterThan(rayon + 2.5)
      for (const piece of pieces) expect(Math.hypot(piece.x - pose.position.x, piece.z - pose.position.z), pose.modele).toBeGreaterThan(rayon + 2)
    }
  })

  it('éloigne deux copies d’un même modèle, et plus encore les grands', () => {
    for (const epoque of EPOQUES) {
      const rayons = new Map(epoque.decor.modeles.map((modele) => [modele.nom, modele.rayon] as const))
      const auSol = planDuDecor(epoque).filter((pose) => !pose.vol)
      for (let i = 0; i < auSol.length; i++) {
        for (let j = i + 1; j < auSol.length; j++) {
          if (auSol[i].modele !== auSol[j].modele) continue
          const ecart = Math.hypot(auSol[i].position.x - auSol[j].position.x, auSol[i].position.z - auSol[j].position.z)
          expect(ecart, auSol[i].modele).toBeGreaterThan(rayons.get(auSol[i].modele)! >= 2 ? 30 : 15)
        }
      }
    }
  })

  it('laisse le fond dégagé derrière chaque pièce, vue depuis sa station', () => {
    // Depuis l'arrêt, la pièce se détache sur le noir : aucun modèle dans l'axe du regard, ni devant ni derrière elle.
    const vues = STOPS.flatMap((stop, index) => {
      if (stop.kind !== 'piece') return []
      const oeil = new Vector3()
      poseA(distanceDe(index), oeil, direction)
      const piece = placeDe(index).position
      return [{ oeil, cap: Math.atan2(piece.x - oeil.x, piece.z - oeil.z), annee: stop.piece.year }]
    })
    expect(vues.length).toBeGreaterThan(10)
    for (const densite of [1, 0.5]) {
      for (const pose of EPOQUES.flatMap((epoque) => planDuDecor(epoque, densite))) {
        for (const { oeil, cap, annee } of vues) {
          const distance = Math.hypot(pose.position.x - oeil.x, pose.position.z - oeil.z)
          if (distance > (pose.vol ? 25 : 45)) continue
          let ecart = Math.abs(Math.atan2(pose.position.x - oeil.x, pose.position.z - oeil.z) - cap)
          if (ecart > Math.PI) ecart = 2 * Math.PI - ecart
          expect(ecart, `${pose.modele} derrière la pièce de ${annee} (densité ${densite})`).toBeGreaterThan(0.3)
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

  it('fait flotter dans le ciel de chaque époque ce qui lui appartient, jamais au sol', () => {
    for (const epoque of EPOQUES) {
      const attendus = epoque.decor.modeles.filter((modele) => modele.vol)
      expect(attendus.length, epoque.cle).toBeGreaterThan(0)
      const enVol = planDuDecor(epoque).filter((pose) => pose.vol)
      // Autant d'objets que prévu : les écarter des pièces n'en retire aucun.
      expect(enVol).toHaveLength(attendus.reduce((somme, modele) => somme + (modele.nombre ?? 0), 0))
      for (const pose of enVol) {
        expect(attendus.map((modele) => modele.nom)).toContain(pose.modele)
        const { ou } = versLaVoie(pose.position)
        poseA(ou, point, direction)
        expect(pose.position.y - point.y).toBeGreaterThan(3)
      }
    }
    expect(planDuDecor(EPOQUES[EPOQUES.length - 1]).filter((pose) => pose.modele === 'prop_lanterne')).toHaveLength(26)
  })

  it('ne fait rien passer dans le visage du visiteur', () => {
    for (const pose of EPOQUES.flatMap((epoque) => planDuDecor(epoque)).filter((p) => p.vol)) {
      // Au moins trois mètres sur le côté de la voie, et jamais agrandi de plus d'un tiers.
      expect(versLaVoie(pose.position).ecart, pose.modele).toBeGreaterThan(3)
      expect(pose.echelle).toBeLessThanOrEqual(1.3)
    }
  })

  it('ne fait rien flotter devant une pièce du musée', () => {
    const pieces = STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index).position : null)).filter((p): p is Vector3 => p !== null)
    for (const pose of EPOQUES.flatMap((epoque) => planDuDecor(epoque)).filter((p) => p.vol)) {
      for (const piece of pieces) expect(Math.hypot(piece.x - pose.position.x, piece.z - pose.position.z), pose.modele).toBeGreaterThan(6)
    }
  })

  it('donne le même décor à chaque visite, et un décor plus léger en mode sobre', () => {
    const epoque = EPOQUES[2]
    expect(planDuDecor(epoque).map((p) => p.position.toArray())).toEqual(planDuDecor(epoque).map((p) => p.position.toArray()))
    expect(planDuDecor(epoque, 0.5).length).toBeLessThan(planDuDecor(epoque).length)
  })
})
