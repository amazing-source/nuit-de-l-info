import { prefersReducedMotion } from '../../lib/quality'
import { DISTANCES, ECART, indexContinu } from './voie'

// Le trajet de l'embarcation sur la voie. C'est la page qui pilote (boutons, clavier, plan) ;
// la scène 3D ne fait que lire `trajet` à chaque image. Le musée se visite donc aussi sans WebGL.

// d = distance parcourue le long des rails (mètres), v = vitesse (m/s), cible = station visée.
export const trajet = { d: DISTANCES[0], v: 0, cible: 0 }

// Station courante en valeur continue, lue par la scène et par l'interface.
export const gallery = { focus: 0 }

// Où le visiteur tourne la tête : de -1 (gauche, haut) à 1 (droite, bas).
export const regard = { x: 0, y: 0 }

// Où se trouve, à l'écran, la pièce de la station : la scène l'écrit à chaque image, l'interface y pose un bouton.
// x, y et rayon sont des fractions de la largeur et de la hauteur de la fenêtre.
export const viseur = { x: 0.5, y: 0.5, rayon: 0, visible: false }

// La scène s'inscrit ici pour redessiner une image quand l'embarcation bouge
// (utile en rendu à la demande : pause, mode sobre).
let redessiner: (() => void) | null = null
export const surMouvement = (rappel: (() => void) | null) => {
  redessiner = rappel
}

// Envoie l'embarcation à une station. Sans animation si on le demande ou si la personne en veut moins.
export function allerA(index: number, immediat = false) {
  const cible = Math.max(0, Math.min(DISTANCES.length - 1, Math.round(index)))
  trajet.cible = cible
  if (immediat || prefersReducedMotion) {
    trajet.d = DISTANCES[cible]
    trajet.v = 0
    gallery.focus = cible
  }
  redessiner?.()
}

// Part vers une station si on en a demandé une (null : on reste où l'on est).
export const partirVers = (index: number | null) => {
  if (index !== null) allerA(index)
}

const ACCELERATION = 7

// Fait avancer l'embarcation pendant dt secondes. Renvoie true tant qu'elle roule.
// Elle accélère, file, puis freine pour s'arrêter pile à la station ; plus la station est loin, plus elle va vite.
export function avancer(dt: number): boolean {
  const but = DISTANCES[trajet.cible]
  const reste = but - trajet.d
  if (Math.abs(reste) < 0.02 && Math.abs(trajet.v) < 0.4) {
    trajet.d = but
    trajet.v = 0
    gallery.focus = indexContinu(but)
    return false
  }
  const stations = Math.abs(reste) / ECART
  const plafond = Math.min(45, 9 + 7 * Math.max(0, stations - 1))
  const voulue = Math.sign(reste) * Math.min(plafond, Math.sqrt(2 * ACCELERATION * Math.abs(reste)))
  const ecart = voulue - trajet.v
  trajet.v += Math.sign(ecart) * Math.min(Math.abs(ecart), ACCELERATION * 1.6 * dt)
  trajet.d += trajet.v * dt
  // Jamais plus loin que la station visée.
  if ((reste > 0 && trajet.d > but) || (reste < 0 && trajet.d < but)) {
    trajet.d = but
    trajet.v = 0
  }
  gallery.focus = indexContinu(trajet.d)
  redessiner?.()
  return true
}

export const focusAt = () => gallery.focus
