import { PIECES, type Piece, type Souvenir } from './pieces'

// Un « arrêt » = une section de la page ET une station sur la voie de la galerie 3D.
// L'ordre de ce tableau est l'ordre de la visite : le DOM et la scène lisent le même.
export type Stop =
  | { key: string; kind: 'seuil' | 'present' | 'sortie'; side: 0 }
  | { key: string; kind: 'piece'; piece: Piece; side: 1 | -1 }

const archives = PIECES.filter((p) => p.kind === 'archive').sort((a, b) => a.year - b.year)

export const SOUVENIRS = PIECES.filter((p): p is Souvenir => p.kind === 'souvenir').sort((a, b) => a.year - b.year)

// La pièce est toujours à droite de la voie et le cartel à gauche de l'écran.
const side = (_n: number): 1 | -1 => 1

export const STOPS: Stop[] = [
  { key: 'seuil', kind: 'seuil', side: 0 },
  ...archives.map((piece, n): Stop => ({ key: piece.id, kind: 'piece', piece, side: side(n) })),
  { key: 'present', kind: 'present', side: 0 },
  ...SOUVENIRS.map((piece, n): Stop => ({ key: piece.id, kind: 'piece', piece, side: side(archives.length + n) })),
  { key: 'sortie', kind: 'sortie', side: 0 },
]

export const PRESENT = STOPS.findIndex((s) => s.kind === 'present')
export const SORTIE = STOPS.length - 1

// Le musée couvre quarante ans : l'entrée est en 2006, le présent en 2026, la sortie en 2046.
export const DEBUT = 2006
export const MAINTENANT = 2026
export const FIN = 2046

// L'année de chaque arrêt, dans l'ordre de la visite.
export const ANNEES = STOPS.map((stop) => {
  if (stop.kind === 'piece') return stop.piece.year
  if (stop.kind === 'seuil') return DEBUT
  return stop.kind === 'present' ? MAINTENANT : FIN
})

// L'année où l'on se trouve pendant le trajet. `station` est la station courante en valeur continue :
// 3,4 = entre la 3e et la 4e, à 40 % du chemin.
export function anneeA(station: number) {
  const s = Math.max(0, Math.min(STOPS.length - 1, station))
  const k = Math.min(STOPS.length - 2, Math.floor(s))
  return ANNEES[k] + (ANNEES[k + 1] - ANNEES[k]) * (s - k)
}

// L'inverse : où se trouve une année sur le parcours, en station continue.
export function stationDe(annee: number) {
  if (annee <= ANNEES[0]) return 0
  for (let k = 0; k < ANNEES.length - 1; k++) {
    if (annee <= ANNEES[k + 1]) return k + (annee - ANNEES[k]) / (ANNEES[k + 1] - ANNEES[k])
  }
  return ANNEES.length - 1
}

export const stopIndex = (key: string) => STOPS.findIndex((s) => s.key === key)

// Une station peut être demandée dans l'adresse (/?station=philae) : le musée y conduit l'embarcation dès l'ouverture.
// Ce sont les liens que le serveur MCP donne à une IA. Renvoie le rang de la station, ou null si elle n'existe pas.
export function stationDemandee(recherche: string): number | null {
  const index = stopIndex(new URLSearchParams(recherche).get('station') ?? '')
  return index > 0 ? index : null
}

export const anchorId = (stop: Stop) => (stop.kind === 'piece' ? `piece-${stop.key}` : stop.key)

// Typographie française : espaces insécables avant la ponctuation haute, dans les guillemets,
// entre les milliers et entre un nombre et son unité. Écrites en \u : elles ne se voient pas dans un éditeur.
export const typo = (text: string) =>
  text
    .replace(/ ([:;?!»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/(?<=\d) (?=\d{3}(?!\d))/g, '\u202f')
    .replace(/(\d) (%|(?:mètres|millions?|milliards?|ans)\b)/g, '$1\u00a0$2')
