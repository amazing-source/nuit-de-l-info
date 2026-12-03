import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { STOPS } from './data/stops'
import { AVANT, distanceDe, DISTANCES, droiteA, ECART, indexContinu, LATERAL, LONGUEUR, placeDe, poseA, STATIONS } from './voie'

const position = new Vector3()
const direction = new Vector3()
const droite = new Vector3()

describe('la voie', () => {
  it('a une station par arrêt, dans l’ordre de la visite', () => {
    expect(STATIONS).toHaveLength(STOPS.length)
    expect(DISTANCES).toHaveLength(STOPS.length)
    expect(DISTANCES[0]).toBeGreaterThan(0)
    expect(DISTANCES[DISTANCES.length - 1]).toBeLessThan(LONGUEUR)
    for (let k = 1; k < DISTANCES.length; k++) expect(DISTANCES[k]).toBeGreaterThan(DISTANCES[k - 1])
  })

  it('passe exactement par chaque station', () => {
    STATIONS.forEach((station, k) => {
      poseA(DISTANCES[k], position, direction)
      expect(position.distanceTo(station)).toBeLessThan(0.01)
      expect(direction.length()).toBeCloseTo(1, 5)
    })
  })

  it('est plus longue que la ligne droite entre deux stations', () => {
    for (let k = 1; k < DISTANCES.length; k++) {
      const rails = DISTANCES[k] - DISTANCES[k - 1]
      expect(rails).toBeGreaterThanOrEqual(STATIONS[k].distanceTo(STATIONS[k - 1]) - 0.01)
      expect(rails).toBeGreaterThanOrEqual(ECART - 0.01)
    }
  })

  it('ne laisse jamais sortir des rails', () => {
    const debut = new Vector3()
    const fin = new Vector3()
    poseA(0, debut, direction)
    poseA(LONGUEUR, fin, direction)
    poseA(-50, position, direction)
    expect(position.distanceTo(debut)).toBe(0)
    poseA(LONGUEUR + 50, position, direction)
    expect(position.distanceTo(fin)).toBe(0)
  })

  it('donne un côté droit à plat, perpendiculaire au sens de la marche', () => {
    for (let d = 0; d <= LONGUEUR; d += 7.3) {
      droiteA(d, droite)
      poseA(d, position, direction)
      expect(droite.y).toBe(0)
      expect(droite.length()).toBeCloseTo(1, 5)
      expect(Math.abs(droite.dot(direction.setY(0).normalize()))).toBeLessThan(1e-6)
    }
    // Au départ, on roule vers -z : la droite du visiteur est du côté des x positifs.
    expect(droiteA(0, droite).x).toBeGreaterThan(0.9)
  })
})

describe('la station courante', () => {
  it('vaut un nombre entier pile à une station', () => {
    DISTANCES.forEach((d, k) => expect(indexContinu(d)).toBeCloseTo(k, 6))
  })

  it('avance en proportion du chemin entre deux stations', () => {
    const [a, b] = [DISTANCES[3], DISTANCES[4]]
    expect(indexContinu(a + (b - a) * 0.5)).toBeCloseTo(3.5, 6)
    expect(indexContinu(a + (b - a) * 0.25)).toBeCloseTo(3.25, 6)
  })

  it('reste entre la première et la dernière station', () => {
    expect(indexContinu(-10)).toBe(0)
    expect(indexContinu(LONGUEUR + 10)).toBe(STOPS.length - 1)
  })

  it('se retrouve en mètres le long des rails, dans les deux sens', () => {
    DISTANCES.forEach((d, k) => expect(distanceDe(k)).toBe(d))
    expect(distanceDe(2.5)).toBeCloseTo((DISTANCES[2] + DISTANCES[3]) / 2, 6)
    expect(distanceDe(-4)).toBe(DISTANCES[0])
    expect(distanceDe(99)).toBe(DISTANCES[DISTANCES.length - 1])
    for (const station of [0.3, 4.75, 9.1]) expect(indexContinu(distanceDe(station))).toBeCloseTo(station, 6)
  })
})

describe('la place d’une pièce', () => {
  // Décalage entre la station et sa pièce, lu dans le repère de l'embarcation à l'arrêt.
  const decalage = (index: number, cote?: 1 | -1) => {
    const place = placeDe(index, cote)
    poseA(DISTANCES[index], position, direction)
    droiteA(DISTANCES[index], droite)
    const delta = place.position.clone().sub(position)
    return { place, delta, lateral: delta.dot(droite), avant: delta.dot(direction.clone().setY(0).normalize()) }
  }

  it('est à droite de la voie, un peu en avant, sous le regard', () => {
    for (const index of [1, 4, 8, 11]) {
      const { delta, lateral, avant } = decalage(index)
      expect(lateral).toBeCloseTo(LATERAL, 5)
      expect(avant).toBeCloseTo(AVANT, 5)
      expect(delta.y).toBeCloseTo(-0.6, 5)
    }
  })

  it('passe à gauche quand on le demande', () => {
    expect(decalage(2, -1).lateral).toBeCloseTo(-LATERAL, 5)
  })

  it('tourne la pièce vers l’embarcation', () => {
    for (const index of [1, 6, 10]) {
      const { place, delta } = decalage(index)
      const versWagon = delta.clone().negate().setY(0).normalize()
      const face = new Vector3(Math.sin(place.rotationY), 0, Math.cos(place.rotationY))
      expect(face.dot(versWagon)).toBeCloseTo(1, 5)
    }
  })
})
