import { Vector3 } from 'three'
import { DEBUT, FIN, stationDe, STOPS } from './data/stops'
import { EPOQUES, type Epoque } from './epoques'
import { prng } from './scene/commun'
import { AVANT, distanceDe, DISTANCES, droiteA, LONGUEUR, placeDe, poseA } from './voie'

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

// Un emplacement tous les cinq mètres et demi, en alternant gauche et droite.
const PAS = 5.5
// À droite de la voie, on laisse la place aux pièces du musée et à leur projecteur.
const DEGAGEMENT = 7
// Ce qui flotte reste au moins à cette distance de la voie, sur le côté.
const ECART_EN_VOL = 4.5

// Le tronçon de voie d'une époque, en mètres : [début, fin]. Les époques se touchent au milieu du trajet
// entre deux années, et à elles toutes elles couvrent la voie d'un bout à l'autre.
export function tronconDe(epoque: Epoque): [number, number] {
  const debut = epoque.debut <= DEBUT ? 0 : distanceDe(stationDe(epoque.debut - 0.5))
  const fin = epoque.fin >= FIN ? LONGUEUR : distanceDe(stationDe(epoque.fin + 0.5))
  return [debut, fin]
}

// Ce que le plan garde libre autour de chaque modèle posé au sol, en plus de la place qu'il prend.
const MARGE_VOIE = 3
// Autour d'une pièce, la caméra tourne à un peu plus de trois mètres quand on l'examine : rien ne doit s'y trouver.
const MARGE_PIECE = 4.6
const MARGE_VOISIN = 1.2
// La distance minimale entre deux copies d'un même modèle, selon sa taille.
const REPETITION_GRAND = 30
const REPETITION_PETIT = 15
// Un modèle gêné par un virage ou par un voisin recule de quelques mètres, deux fois au plus, avant qu'on renonce.
const RECULS = [0, 4, 8]

// Depuis son arrêt, le visiteur regarde la pièce : on garde libre un couloir de cette ouverture (en radians,
// de chaque côté) dans l'axe de son regard, pour qu'elle se détache sur le noir.
const COULOIR = 0.32
const PORTEE_AU_SOL = 46
const PORTEE_EN_VOL = 26

// Un regard : d'où le visiteur regarde une pièce, et dans quelle direction.
type Regard = { oeil: Vector3; cap: number }

// La voie, un point par mètre, les pièces du musée et les regards posés sur elles :
// ce qu'un modèle ne doit jamais toucher ni cacher.
let reperes: { voie: Vector3[]; pieces: Vector3[]; regards: Regard[] } | null = null
function lireReperes() {
  if (reperes) return reperes
  const direction = new Vector3()
  const voie = Array.from({ length: Math.ceil(LONGUEUR) + 1 }, (_, d) => {
    const point = new Vector3()
    poseA(Math.min(d, LONGUEUR), point, direction)
    return point
  })
  const pieces: Vector3[] = []
  const regards: Regard[] = []
  STOPS.forEach((stop, index) => {
    if (stop.kind !== 'piece') return
    const piece = placeDe(index).position
    const oeil = new Vector3()
    poseA(distanceDe(index), oeil, direction)
    pieces.push(piece)
    regards.push({ oeil, cap: Math.atan2(piece.x - oeil.x, piece.z - oeil.z) })
  })
  reperes = { voie, pieces, regards }
  return reperes
}

const aPlat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)

// Vrai si un objet posé là, de ce rayon, se trouverait dans l'axe d'un regard, à moins de `portee` mètres.
function dansUnRegard(regards: Regard[], place: Vector3, rayon: number, portee: number) {
  return regards.some(({ oeil, cap }) => {
    const distance = aPlat(oeil, place)
    if (distance > portee) return false
    let ecart = Math.abs(Math.atan2(place.x - oeil.x, place.z - oeil.z) - cap)
    if (ecart > Math.PI) ecart = 2 * Math.PI - ecart
    return ecart < COULOIR + Math.atan2(rayon, distance)
  })
}

type Posee = { position: Vector3; rayon: number }

// `densite` : 1 en temps normal, moins en mode sobre (moins de modèles, donc moins de triangles).
// Le plan est fait pour toutes les époques à la fois : là où la voie tourne, les modèles de deux époques
// voisines se retrouvent côte à côte, et ils ne doivent pas se chevaucher.
export function planDuDecor(epoque: Epoque, densite = 1): Pose[] {
  let plan = plans.get(densite)
  if (!plan) {
    plan = new Map()
    const posees: Posee[] = []
    for (const chacune of EPOQUES) plan.set(chacune.cle, planDe(chacune, densite, posees))
    plans.set(densite, plan)
  }
  return plan.get(epoque.cle) ?? []
}
const plans = new Map<number, Map<string, Pose[]>>()

function planDe(epoque: Epoque, densite: number, posees: Posee[]): Pose[] {
  const { voie, pieces, regards } = lireReperes()
  const random = prng(epoque.debut * 7)
  const [debut, fin] = tronconDe(epoque)
  const auSol = epoque.decor.modeles.filter((modele) => !modele.vol)
  const enVol = epoque.decor.modeles.filter((modele) => modele.vol)
  const position = new Vector3()
  const direction = new Vector3()
  const droite = new Vector3()
  const poses: Pose[] = []

  let rang = Math.floor(random() * auSol.length)
  // À chaque pas, un emplacement à gauche et un à droite. En mode sobre, un pas sur deux.
  const emplacements = []
  for (let d = debut; d <= fin; d += PAS / densite) emplacements.push({ d, cote: -1 }, { d: d + PAS / 2, cote: 1 })
  for (const { d, cote } of auSol.length > 0 ? emplacements : []) {
    const hasard = [random(), random(), random()]
    const devantUnePiece = STOPS.some((stop, i) => stop.kind === 'piece' && Math.abs(DISTANCES[i] + AVANT - d) < DEGAGEMENT)
    if (d > fin || (cote === 1 && devantUnePiece)) continue
    poseA(d, position, direction)
    droiteA(d, droite)
    const echelle = 0.9 + hasard[2] * 0.25
    // On fait défiler les modèles dans l'ordre : deux voisins ne sont jamais identiques.
    // Si celui dont c'est le tour ne tient pas ici (un virage, un voisin trop proche), on essaie les suivants ;
    // il garde son tour et sera le premier essayé à l'emplacement d'après.
    for (let essai = 0; essai < auSol.length; essai++) {
      const modele = auSol[(rang + essai) % auSol.length]
      if (modele.nom === poses[poses.length - 1]?.modele) continue
      const rayon = modele.rayon * echelle
      const place = new Vector3()
      const libre = RECULS.some((plusLoin) => {
        place.copy(position).addScaledVector(droite, cote * (modele.recul + hasard[0] * 3 + (cote === 1 ? 2.5 : 0) + plusLoin))
        return (
          voie.every((point) => aPlat(point, place) > Math.max(4.6, rayon + MARGE_VOIE)) &&
          pieces.every((piece) => aPlat(piece, place) > Math.max(3.6, rayon + MARGE_PIECE)) &&
          !dansUnRegard(regards, place, rayon, PORTEE_AU_SOL) &&
          posees.every((autre) => aPlat(autre.position, place) > rayon + autre.rayon + MARGE_VOISIN) &&
          // Deux copies du même modèle ne se voient pas côte à côte : les grands se répètent moins souvent encore.
          poses.every((autre) => autre.modele !== modele.nom || aPlat(autre.position, place) > (modele.rayon >= 2 ? REPETITION_GRAND : REPETITION_PETIT))
        )
      })
      if (!libre) continue
      if (essai === 0) rang++
      // Le sol du décor est un peu sous les rails, comme le pied des socles.
      place.y = position.y - 0.55
      posees.push({ position: place, rayon })
      poses.push({
        modele: modele.nom,
        position: place,
        rotationY: Math.atan2(position.x - place.x, position.z - place.z) + (hasard[1] - 0.5) * 0.9,
        echelle,
        vol: false,
      })
      break
    }
  }

  // Ce qui flotte : réparti au hasard dans le ciel de l'époque, des deux côtés de la voie.
  // Jamais juste au-dessus des rails : une lanterne à hauteur de visage boucherait la vue.
  for (const modele of enVol) {
    const total = Math.round((modele.nombre ?? 16) * densite)
    // Quelques tirages tombent trop près d'une pièce du musée : on les rejette et on retire, sans jamais boucler sans fin.
    for (let i = 0, essais = 0; i < total && essais < total * 8; essais++) {
      const d = debut + (fin - debut) * random()
      poseA(d, position, direction)
      droiteA(d, droite)
      const cote = essais % 2 === 0 ? -1 : 1
      const place = position.clone().addScaledVector(droite, cote * (ECART_EN_VOL + modele.rayon + random() * 13))
      place.y = position.y + 3.5 + random() * 7.5
      const pose = { modele: modele.nom, position: place, rotationY: random() * Math.PI * 2, echelle: 0.7 + random() * 0.6, vol: true }
      if (pieces.some((piece) => aPlat(piece, place) < DEGAGEMENT) || dansUnRegard(regards, place, modele.rayon, PORTEE_EN_VOL)) continue
      poses.push(pose)
      i++
    }
  }
  return poses
}
