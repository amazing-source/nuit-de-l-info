import { Matrix4, Quaternion, Vector3 } from 'three'
import { ANNEES, DEBUT, FIN, MAINTENANT, stationDe, STOPS } from './data/stops'
import { prng } from './scene/commun'
import { distanceDe, DISTANCES, droiteA, poseA } from './voie'

// Le plan des portiques : un par année, de 2006 à 2046, posés le long de la voie.
// Ce fichier ne contient que de la géométrie, comme voie.ts : la scène 3D se charge de les dessiner.

const HAUT = new Vector3(0, 1, 0)
// Demi-largeur et hauteur d'un portique, en mètres.
export const DEMI = 2.3
export const HAUTEUR = 3.5
// Chaque portique est un peu avant son année : à une station, l'embarcation s'arrête juste après l'avoir passé.
const RECUL = 1.8

export type Portique = {
  annee: number
  position: Vector3
  cap: Quaternion
  droite: Vector3
  majeur: boolean
  eclat: number
  // Montant gauche, montant droit, traverse : présents ou non.
  morceaux: boolean[]
}

export function construirePortiques(): Portique[] {
  const random = prng(DEBUT)
  const direction = new Vector3()
  const cible = new Vector3()
  const base = new Matrix4()
  const portiques: Portique[] = []
  for (let annee = DEBUT; annee <= FIN; annee++) {
    const position = new Vector3()
    const droite = new Vector3()
    const d = Math.max(0, distanceDe(stationDe(annee)) - RECUL)
    poseA(d, position, direction)
    droiteA(d, droite)
    base.lookAt(position, cible.copy(position).add(direction), HAUT)
    const majeur = ANNEES.includes(annee)
    const oubli = Math.max(0, (annee - MAINTENANT) / (FIN - MAINTENANT))
    const morceaux = [0, 1, 2].map(() => majeur || random() > 0.6 * oubli)
    // Juste après une station, le montant de droite passerait entre le visiteur et la pièce : on l'enlève.
    if (STOPS.some((stop, k) => stop.kind === 'piece' && d > DISTANCES[k] - 0.5 && d < DISTANCES[k] + 5)) morceaux[1] = false
    portiques.push({
      annee,
      position,
      cap: new Quaternion().setFromRotationMatrix(base),
      droite,
      majeur,
      eclat: (majeur ? 0.8 : 0.3) * (1 - 0.55 * oubli),
      morceaux,
    })
  }
  return portiques
}
