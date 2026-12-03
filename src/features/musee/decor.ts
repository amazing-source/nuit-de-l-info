import { Vector3 } from 'three'
import { DEBUT, FIN, stationDe, STOPS } from './data/stops'
import type { Epoque } from './epoques'
import { prng } from './scene/commun'
import { AVANT, distanceDe, DISTANCES, droiteA, LONGUEUR, poseA } from './voie'

// Le plan du décor : où poser chaque modèle d'une époque, de part et d'autre de la voie.
// Ce fichier ne contient que de la géométrie, comme voie.ts : la scène 3D charge les modèles et les pose.

export type Pose = {
  modele: string
  position: Vector3
  // Le modèle fait face à la voie, à peu près.
  rotationY: number
  echelle: number
  // En l'air (une lanterne) plutôt que posé au sol.
  vol: boolean
}

// Un emplacement tous les six mètres et demi, en alternant gauche et droite.
const PAS = 6.5
// À droite de la voie, on laisse la place aux pièces du musée et à leur projecteur.
const DEGAGEMENT = 7

// Le tronçon de voie d'une époque, en mètres : [début, fin]. Les époques se touchent au milieu du trajet
// entre deux années, et à elles toutes elles couvrent la voie d'un bout à l'autre.
export function tronconDe(epoque: Epoque): [number, number] {
  const debut = epoque.debut <= DEBUT ? 0 : distanceDe(stationDe(epoque.debut - 0.5))
  const fin = epoque.fin >= FIN ? LONGUEUR : distanceDe(stationDe(epoque.fin + 0.5))
  return [debut, fin]
}

// `densite` : 1 en temps normal, moins en mode sobre (moins de modèles, donc moins de triangles).
export function planDuDecor(epoque: Epoque, densite = 1): Pose[] {
  const random = prng(epoque.debut * 7)
  const [debut, fin] = tronconDe(epoque)
  const auSol = epoque.decor.modeles.filter((modele) => !modele.vol)
  const enVol = epoque.decor.modeles.filter((modele) => modele.vol)
  const position = new Vector3()
  const direction = new Vector3()
  const droite = new Vector3()
  const poses: Pose[] = []

  let rang = Math.floor(random() * auSol.length)
  for (let d = debut, k = 0; d <= fin && auSol.length > 0; d += PAS / densite, k++) {
    const cote = k % 2 === 0 ? -1 : 1
    const hasard = [random(), random(), random()]
    const devantUnePiece = STOPS.some((stop, i) => stop.kind === 'piece' && Math.abs(DISTANCES[i] + AVANT - d) < DEGAGEMENT)
    if (cote === 1 && devantUnePiece) continue
    // On fait défiler les modèles dans l'ordre : deux voisins ne sont jamais identiques.
    const modele = auSol[rang++ % auSol.length]
    poseA(d, position, direction)
    droiteA(d, droite)
    const recul = modele.recul + hasard[0] * 3 + (cote === 1 ? 2.5 : 0)
    const place = position.clone().addScaledVector(droite, cote * recul)
    // Le sol du décor est un peu sous les rails, comme le pied des socles.
    place.y = position.y - 0.55
    poses.push({
      modele: modele.nom,
      position: place,
      rotationY: Math.atan2(position.x - place.x, position.z - place.z) + (hasard[1] - 0.5) * 0.9,
      echelle: 0.9 + hasard[2] * 0.25,
      vol: false,
    })
  }

  // Ce qui flotte : réparti au hasard dans le ciel de l'époque, des deux côtés et au-dessus de la voie.
  for (const modele of enVol) {
    for (let i = 0; i < Math.round(26 * densite); i++) {
      const d = debut + (fin - debut) * random()
      poseA(d, position, direction)
      droiteA(d, droite)
      const place = position.clone().addScaledVector(droite, (random() * 2 - 1) * 17)
      place.y = position.y + 3.5 + random() * 7.5
      poses.push({ modele: modele.nom, position: place, rotationY: random() * Math.PI * 2, echelle: 0.8 + random() * 0.9, vol: true })
    }
  }
  return poses
}
