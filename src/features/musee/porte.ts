import { anneeA, FIN, MAINTENANT } from './data/stops'
import { DISTANCES, LONGUEUR } from './voie'

// La porte du présent : la grande porte au bout de la voie, par laquelle on rentre en 2026.
// Les rails la traversent. Arrivé à la dernière station, on peut la franchir : l'embarcation repart,
// passe l'anneau dans un éblouissement, et l'on se retrouve dans le présent.
// Ce fichier ne contient que de la géométrie et des dosages : la scène 3D et l'interface le lisent.

// La dernière station (la sortie), en mètres le long des rails.
export const D_SORTIE = DISTANCES[DISTANCES.length - 1]
// La porte se tient huit mètres après elle ; la voie continue derrière l'anneau, dans la lumière.
export const RECUL = 8
export const D_PORTE = D_SORTIE + RECUL
// Jusqu'où roule l'embarcation quand elle franchit la porte : un peu au-delà de l'anneau, pas plus loin que les rails.
export const D_AU_DELA = Math.min(LONGUEUR, D_PORTE + 1.2)

// Une montée douce de 0 à 1 quand x va de a à b.
const lisse = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// La présence de la porte : 0 de loin, 1 dans les dernières stations. Sa lumière monte quand on approche.
export const presence = (d: number) => 1 - lisse(LONGUEUR - d, 25, 80)

// L'avancée de la traversée : 0 à la dernière station, 1 au passage de l'anneau.
export const traversee = (d: number) => Math.min(1, Math.max(0, (d - D_SORTIE) / RECUL))

// L'éblouissement : rien pendant la première moitié de la traversée, tout blanc au passage de l'anneau.
export const eblouissement = (d: number) => lisse(traversee(d), 0.5, 1)

// L'embarcation est arrivée de l'autre côté de l'anneau.
export const auDela = (d: number) => d >= D_AU_DELA

// L'écran blanc, d'une image à la suivante. Il suit l'éblouissement, sans jamais sauter : il lui faut un quart de
// seconde pour monter, et une seconde et demie pour se dissiper une fois arrivé dans le présent.
export function blancSuivant(blanc: number, d: number, franchit: boolean, dt: number) {
  const cible = franchit && auDela(d) ? 0 : eblouissement(d)
  return cible > blanc ? Math.min(cible, blanc + dt / 0.25) : Math.max(cible, blanc - dt / 1.5)
}

// L'année affichée en grand pendant le trajet : celle de la voie. Pendant la traversée, elle redescend
// de la dernière année du musée jusqu'au présent : on rentre.
export function anneeDuTrajet(focus: number, d: number, franchit: boolean) {
  return franchit ? Math.round(FIN - (FIN - MAINTENANT) * traversee(d)) : Math.round(anneeA(focus))
}

// On est dans le présent quand la traversée est finie : la porte est franchie et l'embarcation s'est arrêtée.
export const dansLePresent = (franchit: boolean, roule: boolean) => franchit && !roule
