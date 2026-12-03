import { CatmullRomCurve3, Vector3 } from 'three'
import { STOPS } from './data/stops'

// La voie du musée : des rails qui serpentent dans la mémoire, de l'entrée (2006) à la sortie (2046).
// Chaque arrêt de STOPS est une station sur la voie. Ce fichier ne contient que de la géométrie :
// pas d'affichage, pas d'état. La scène 3D et l'interface le lisent tous les deux.

// Distance entre deux stations, à vol d'oiseau, en mètres.
export const ECART = 16

const HAUT = new Vector3(0, 1, 0)

// Les stations : la voie ondule de gauche à droite et monte et descend doucement, comme une attraction.
export const STATIONS = STOPS.map((_, k) => new Vector3(7 * Math.sin(k * 1.05), 0.9 * Math.sin(k * 0.7), -k * ECART))

// Un point avant le départ et un après l'arrivée : la voie arrive et repart droite.
const premier = STATIONS[0]
const dernier = STATIONS[STATIONS.length - 1]
const points = [
  new Vector3(premier.x, premier.y, premier.z + ECART * 0.6),
  ...STATIONS,
  new Vector3(dernier.x, dernier.y, dernier.z - ECART * 0.6),
]

const PAR_TRONCON = 40
const DIVISIONS = (points.length - 1) * PAR_TRONCON

export const COURBE = new CatmullRomCurve3(points, false, 'centripetal')
COURBE.arcLengthDivisions = DIVISIONS
const longueurs = COURBE.getLengths(DIVISIONS)

export const LONGUEUR = longueurs[DIVISIONS]

// Distance de chaque station depuis le début de la voie, en mètres le long des rails.
export const DISTANCES = STATIONS.map((_, k) => longueurs[(k + 1) * PAR_TRONCON])

const borner = (d: number) => Math.min(LONGUEUR, Math.max(0, d))

// Position et direction de la voie à la distance d. Les vecteurs passés en sortie sont réutilisés.
export function poseA(d: number, position: Vector3, direction: Vector3) {
  const u = borner(d) / LONGUEUR
  COURBE.getPointAt(u, position)
  COURBE.getTangentAt(u, direction)
}

// Le côté droit de la voie à la distance d (à plat, sans tenir compte de la pente).
export function droiteA(d: number, sortie: Vector3) {
  COURBE.getTangentAt(borner(d) / LONGUEUR, sortie)
  return sortie.cross(HAUT).setY(0).normalize()
}

// Station courante en valeur continue : 3,4 = entre la 3e et la 4e station, à 40 % du chemin.
export function indexContinu(d: number): number {
  const n = DISTANCES.length
  if (d <= DISTANCES[0]) return 0
  for (let k = 0; k < n - 1; k++) {
    if (d < DISTANCES[k + 1]) return k + (d - DISTANCES[k]) / (DISTANCES[k + 1] - DISTANCES[k])
  }
  return n - 1
}

// L'inverse : la distance le long des rails pour une station donnée en valeur continue.
export function distanceDe(station: number): number {
  const s = Math.max(0, Math.min(DISTANCES.length - 1, station))
  const k = Math.min(DISTANCES.length - 2, Math.floor(s))
  return DISTANCES[k] + (DISTANCES[k + 1] - DISTANCES[k]) * (s - k)
}

// Où poser la pièce d'une station : à droite de la voie, un peu en avant de l'arrêt,
// tournée vers l'embarcation. `cote` vaut 1 (droite) ou -1 (gauche).
export const LATERAL = 4
export const AVANT = 2.6

export function placeDe(index: number, cote: 1 | -1 = 1) {
  const position = new Vector3()
  const direction = new Vector3()
  poseA(DISTANCES[index], position, direction)
  const droite = droiteA(DISTANCES[index], new Vector3())
  const a_plat = direction.clone().setY(0).normalize()
  const piece = position.clone().addScaledVector(droite, LATERAL * cote).addScaledVector(a_plat, AVANT)
  // Le socle part un peu sous la voie : la sphère arrive à hauteur d'yeux.
  piece.y = position.y - 0.6
  const versWagon = position.clone().sub(piece)
  return { position: piece, rotationY: Math.atan2(versWagon.x, versWagon.z) }
}
