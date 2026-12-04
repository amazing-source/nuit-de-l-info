import { PIECES, type Piece } from './data/pieces'
import { epoqueDe } from './epoques'
import { prng } from './hasard'
import { cadenceDefile } from './intro'
import { sonDefile } from './sfx'

// Le défilé des souvenirs, après la plongée dans l'écran : on tombe dans un tunnel, et chaque souvenir du musée
// arrive du fond, grossit et nous frôle, de 2007 à 2046, de plus en plus vite, comme une vie devant les yeux.
// Ce fichier calcule le plan du vol. L'écran (ui/Defile.tsx) le dessine avec des animations CSS, sans une ligne
// de JavaScript par image, et le son (sfx.ts) le suit sur l'horloge audio.

export type Vol = {
  id: string
  annee: number
  titre: string
  // Un souvenir du futur passe à moitié effacé. `reste` : ce qu'il en reste, en pourcentage.
  partiel: boolean
  reste: number
  // Le départ du vol et sa durée, en millisecondes. `suivant` : le temps pendant lequel son année reste affichée.
  t: number
  duree: number
  suivant: number
  // Où il nous frôle : un décalage par rapport au centre (en vmin) et un angle (en degrés).
  x: number
  y: number
  angle: number
  // La couleur de son époque.
  couleur: string
}

// `epoques` : quand chaque époque commence à teinter le tunnel, et pour combien de temps.
// `present` : l'instant où l'on dépasse le présent. `fin` : le dernier souvenir est passé. `total` : on peut passer à la suite.
export type Plan = {
  vols: Vol[]
  epoques: { t: number; duree: number; couleur: string }[]
  present: number
  fin: number
  total: number
}

// L'éclair blanc de la plongée, avant le premier souvenir ; et le retour au présent, à la fin.
const ECLAIR = 250
export const RETOUR = 2600
// L'angle d'or : chaque souvenir arrive d'un côté différent du précédent, sans jamais se répéter.
const ANGLE_D_OR = 2.39996
const arrondi = (valeur: number) => Math.round(valeur * 10) / 10

export function planDefile(pieces: Pick<Piece, 'id' | 'year' | 'title' | 'kind'>[] = PIECES, graine = 2046): Plan {
  const tries = [...pieces].sort((a, b) => a.year - b.year)
  const cadence = cadenceDefile(tries.length, 420, 90)
  const hasard = prng(graine)
  let t = ECLAIR
  const vols = tries.map((piece, i): Vol => {
    const direction = i * ANGLE_D_OR + (hasard() - 0.5) * 0.6
    const rayon = 20 + hasard() * 8
    const partiel = piece.kind === 'souvenir'
    const reste = Math.round(22 + hasard() * 40)
    const vol = {
      id: piece.id,
      annee: piece.year,
      titre: piece.title,
      partiel,
      reste: partiel ? reste : 100,
      t,
      // Un vol dure trois fois l'écart entre deux souvenirs : plusieurs sont en l'air en même temps.
      duree: Math.max(600, Math.round(cadence[i] * 3)),
      suivant: cadence[i],
      // Plus large que haut : sur un écran en paysage, les souvenirs passent surtout à gauche et à droite.
      x: arrondi(Math.cos(direction) * rayon * 1.5),
      y: arrondi(Math.sin(direction) * rayon * 0.6),
      angle: arrondi((hasard() - 0.5) * 16),
      couleur: epoqueDe(piece.year).accent,
    }
    t += cadence[i]
    return vol
  })
  const dernier = vols.at(-1)
  const fin = dernier ? dernier.t + dernier.duree : ECLAIR
  // La dernière année reste affichée jusqu'à ce que son souvenir soit passé.
  if (dernier) dernier.suivant = dernier.duree
  // Chaque époque teinte le tunnel à partir de son premier souvenir, jusqu'un peu après le premier de la suivante.
  const debuts = vols.filter((vol, i) => i === 0 || vol.couleur !== vols[i - 1].couleur)
  const epoques = debuts.map((vol, i) => ({ t: vol.t, duree: (debuts[i + 1]?.t ?? fin) - vol.t + 500, couleur: vol.couleur }))
  return { vols, epoques, present: vols.find((vol) => vol.partiel)?.t ?? fin, fin, total: fin + RETOUR }
}

// Lance le défilé : le son, s'il est permis, puis la suite quand tout est passé. Renvoie de quoi tout arrêter.
export function jouerDefile(plan: Plan, sonPermis: boolean, onFin: () => void) {
  const couper = sonPermis ? sonDefile(plan.vols, plan.present, plan.fin) : () => {}
  const minuterie = setTimeout(onFin, plan.total)
  return () => {
    clearTimeout(minuterie)
    couper()
  }
}
