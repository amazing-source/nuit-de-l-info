import { prefersReducedMotion } from '../../lib/quality'
import { D_AU_DELA, D_SORTIE } from './porte'
import { DISTANCES, ECART, indexContinu } from './voie'

// Le trajet de l'embarcation sur la voie. C'est la page qui pilote (boutons, clavier, plan) ;
// la scène 3D ne fait que lire `trajet` à chaque image. Le musée se visite donc aussi sans WebGL.

// d = distance parcourue le long des rails (mètres), v = vitesse (m/s), cible = station visée.
// franchit = l'embarcation a quitté la dernière station pour passer la porte du présent.
export const trajet = { d: DISTANCES[0], v: 0, cible: 0, franchit: false }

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

// Le regard revient au centre à chaque départ : la souris peut être restée sur le bouton cliqué (en bas à gauche pour
// « Partir »), et la tête resterait tournée de ce côté pendant tout le trajet, la pièce hors de l'image.
// Dès que la souris bouge, elle reprend la main.
function recentrerRegard() {
  regard.x = 0
  regard.y = 0
}

// Envoie l'embarcation à une station. Sans animation si on le demande ou si la personne en veut moins.
export function allerA(index: number, immediat = false) {
  const cible = Math.max(0, Math.min(DISTANCES.length - 1, Math.round(index)))
  recentrerRegard()
  trajet.cible = cible
  // Repartir vers une station, c'est revenir de ce côté-ci de la porte.
  trajet.franchit = false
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
const DERNIERE = DISTANCES.length - 1

// Franchit la porte du présent : l'embarcation repart de la dernière station et passe l'anneau.
// Sans animation pour qui en veut moins : on est tout de suite de l'autre côté.
export function franchir() {
  recentrerRegard()
  trajet.cible = DERNIERE
  trajet.franchit = true
  if (prefersReducedMotion) {
    trajet.d = D_AU_DELA
    trajet.v = 0
  }
  redessiner?.()
}

// Un pas en avant ou en arrière (les flèches du clavier). Arrêté à la dernière station, un pas en avant franchit la porte.
export function pas(sens: number) {
  const auBout = trajet.cible === DERNIERE && Math.abs(trajet.d - D_SORTIE) < 0.5
  if (sens > 0 && (auBout || trajet.franchit)) {
    if (!trajet.franchit) franchir()
    return
  }
  allerA(trajet.cible + sens)
}

// La traversée : pas de freinage, l'embarcation prend son élan jusqu'à l'anneau et s'arrête juste derrière.
// Elle part doucement : un peu plus de deux secondes pour passer, le temps de voir la porte venir.
function traverser(dt: number): boolean {
  if (trajet.d >= D_AU_DELA) {
    trajet.d = D_AU_DELA
    trajet.v = 0
    return false
  }
  trajet.v = Math.max(trajet.v, 0) + ACCELERATION * 0.5 * dt
  trajet.d = Math.min(D_AU_DELA, trajet.d + trajet.v * dt)
  gallery.focus = DERNIERE
  redessiner?.()
  return true
}

// Fait avancer l'embarcation pendant dt secondes. Renvoie true tant qu'elle roule.
// Elle accélère, file, puis freine pour s'arrêter pile à la station ; plus la station est loin, plus elle va vite.
export function avancer(dt: number): boolean {
  if (trajet.franchit) return traverser(dt)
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

// Ce que fait une touche pendant la visite : rien, examiner la pièce (E), ou un pas d'une station (+1 ou -1).
// Une fonction simple, sans navigateur, pour être testée : Musee.tsx ne fait que l'appliquer.
export type Conduite = 'rien' | 'examiner' | 1 | -1
type Touche = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target?: unknown }
type Cible = { closest?: (selecteur: string) => unknown } | null
const EN_AVANT = ['ArrowRight', 'ArrowUp', 'PageDown']
const EN_ARRIERE = ['ArrowLeft', 'ArrowDown', 'PageUp']

export function conduite(touche: Touche, doc: { querySelector: (selecteur: string) => unknown }, introOuverte = false): Conduite {
  // Pendant l'intro, avec Ctrl, Alt ou Cmd (un raccourci), ou dans un champ : le clavier ne conduit pas.
  if (introOuverte || touche.ctrlKey || touche.metaKey || touche.altKey) return 'rien'
  if ((touche.target as Cible)?.closest?.('input, textarea, select, dialog')) return 'rien'
  // Un jeu (Casser cette page, ANOMALIE 2046), la Salle des jeux ou le plan est ouvert : le musée derrière ne bouge pas,
  // même si le focus est retombé sur la page.
  if (doc.querySelector('dialog[open]')) return 'rien'
  if (touche.key === 'e' || touche.key === 'E') return 'examiner'
  if (EN_AVANT.includes(touche.key)) return 1
  if (EN_ARRIERE.includes(touche.key)) return -1
  return 'rien'
}
