import type { CardId } from '../ids'
import { POCKETS } from '../roulette'

// Où se tient chaque chose sur la table d'Obscura, en mètres (y vers le haut, z vers le visiteur).
// Des fonctions simples, sans three.js : la scène les lit à chaque image, les tests aussi.

export const FELT = 0.8 // la hauteur du tapis
export const WHEEL = { x: 0.68, z: -0.1 } // le centre de la roulette, posée sur le tapis
export const SHOE = { x: -0.92, z: -0.3, yaw: 0.55 } // le sabot, d'où sortent les cartes
export const CARD_SCALE = 2 // les cartes sont dessinées deux fois plus grandes que nature : on les lit de loin
export const TRACK = 0.335 // le rayon de la piste où roule la bille
export const POCKET = 0.255 // le rayon des cases
const STEP = (2 * Math.PI) / POCKETS.length

export type Pose = { x: number; y: number; z: number; yaw: number; up: boolean; shown: boolean }

const CARD_Y = FELT + 0.002

// La place d'une carte : dans la donne (trois places au centre du tapis), dans le jeu du visiteur
// (un éventail à gauche, du côté de son panneau « Votre jeu »), ou rentrée dans le sabot.
export function cardPose(id: CardId, hand: readonly CardId[], active: readonly CardId[]): Pose {
  const dealt = hand.indexOf(id)
  if (dealt >= 0) return { x: -0.62 + dealt * 0.26, y: CARD_Y, z: -0.12, yaw: tilt(id), up: true, shown: true }
  const kept = active.indexOf(id)
  if (kept >= 0) return { x: -1.0 + kept * 0.045, y: CARD_Y + kept * 0.0015, z: 0.16 + kept * 0.008, yaw: 0.35 - kept * 0.07, up: true, shown: true }
  return { x: SHOE.x + 0.06, y: FELT + 0.06, z: SHOE.z + 0.08, yaw: SHOE.yaw, up: false, shown: false }
}

// Un léger désordre, toujours le même pour une carte : une main posée par une croupière, pas par une machine.
export function tilt(id: CardId) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997
  return ((h % 13) - 6) * 0.012
}

// Les jetons du visiteur, en piles de douze, sur deux rangées entre la donne et la roulette. Au-delà de 96, la table est pleine.
export const CHIP = { radius: 0.03, height: 0.0063, perPile: 12, max: 96 }
export const PILE_COLORS = ['#5236ab', '#f2efe9', '#e31937', '#ff5a1f'] as const

export type Chip = { x: number; y: number; z: number; color: (typeof PILE_COLORS)[number] }

export function chipsOf(count: number): Chip[] {
  const n = Math.max(0, Math.min(CHIP.max, Math.floor(count)))
  return Array.from({ length: n }, (_, i) => {
    const pile = Math.floor(i / CHIP.perPile)
    const level = i % CHIP.perPile
    const row = pile % 2
    const column = Math.floor(pile / 2)
    return {
      x: 0.08 + column * 0.068 + row * 0.034,
      y: FELT + level * CHIP.height,
      z: 0.13 + row * 0.066,
      color: PILE_COLORS[pile % PILE_COLORS.length],
    }
  })
}

// --- La roulette. L'angle d'une case se compte depuis le fond de la table, dans le sens des aiguilles d'une montre
// vu d'en haut, comme sur la roue dessinée de la salle (roulette.ts). Le rotor est tourné pour que la case tirée
// finisse devant le visiteur : c'est là que la bille s'arrête.

export const rotorAngle = (turn: number) => (turn + 0.5) * STEP + Math.PI

const easeOut = (t: number) => 1 - (1 - t) ** 3
const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export type WheelPose = { rotor: number; ball: number; radius: number; lift: number }

// La roue entre deux tirages, au temps t (de 0 à 1) : le rotor tourne d'un côté, la bille de l'autre,
// puis elle quitte la piste, rebondit et tombe dans sa case, qui l'emporte jusqu'à l'arrêt devant le visiteur.
export function wheelPose(t: number, from: number, to: number): WheelPose {
  const p = clamp01(t)
  const start = rotorAngle(from)
  const end = rotorAngle(to)
  const rotor = start + (end - start) * easeOut(p)
  // La case tirée, dans le repère de la table : elle arrive devant (π) quand le rotor s'arrête.
  const pocket = Math.PI + (end - rotor)
  const free = Math.PI - (1 - easeOut(p)) * 6 * Math.PI
  const drop = smooth(clamp01((p - 0.55) / 0.3))
  return {
    rotor,
    ball: free + (pocket - free) * drop,
    radius: TRACK + (POCKET - TRACK) * drop,
    lift: drop > 0 && drop < 1 ? Math.abs(Math.sin(drop * Math.PI * 3)) * 0.012 * (1 - drop) : 0,
  }
}

// Un point de la roulette, à cet angle et à ce rayon, dans le repère de la table.
export const onWheel = (angle: number, radius: number) => ({ x: WHEEL.x + radius * Math.sin(angle), z: WHEEL.z - radius * Math.cos(angle) })

// --- La caméra : de face et en surplomb sur un écran large ; plus haute, plus large et plus loin sur un téléphone,
// où la table occupe le haut de l'écran au-dessus de la main.
export type Framing = { fov: number; position: [number, number, number]; target: [number, number, number] }

export function framing(aspect: number): Framing {
  const wide = clamp01((aspect - 0.5) / 1.1)
  const mix = (portrait: number, landscape: number) => portrait + (landscape - portrait) * wide
  return {
    fov: mix(46, 30),
    position: [0, mix(4.1, 2.95), mix(3.3, 3.35)],
    target: [0, mix(0.5, 0.32), mix(-0.15, -0.05)],
  }
}
