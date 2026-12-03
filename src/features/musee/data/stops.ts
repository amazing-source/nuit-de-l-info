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

export const stopIndex = (key: string) => STOPS.findIndex((s) => s.key === key)

export const anchorId = (stop: Stop) => (stop.kind === 'piece' ? `piece-${stop.key}` : stop.key)

// Typographie française : espaces insécables avant la ponctuation haute, dans les guillemets,
// entre les milliers et entre un nombre et son unité. Écrites en \u : elles ne se voient pas dans un éditeur.
export const typo = (text: string) =>
  text
    .replace(/ ([:;?!»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/(?<=\d) (?=\d{3}(?!\d))/g, '\u202f')
    .replace(/(\d) (%|(?:mètres|millions?|milliards?|ans)\b)/g, '$1\u00a0$2')
