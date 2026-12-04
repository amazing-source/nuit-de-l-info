import { FAMILLES, PIECES, THEMES, type Piece } from '../musee/data/pieces.js'

// Le musée, vu par une IA : les mêmes pièces que celles que le site montre (data/pieces.ts), cherchées et
// présentées en texte. Rien n'est recopié ici : si une pièce change sur le site, l'IA lit la nouvelle version.

export const IDS = PIECES.map((piece) => piece.id)
// Les souvenirs du futur : les seuls qu'on peut ancrer dans la mémoire collective.
export const FUTURS = PIECES.filter((piece) => piece.kind === 'souvenir').map((piece) => piece.id)
export const CLES_THEMES = Object.keys(THEMES)

export const pieceDe = (id: string) => PIECES.find((piece) => piece.id === id)

// Une archive est un fait réel et sourcé ; un souvenir du futur est imaginé. L'IA doit toujours savoir lequel.
const genreDe = (piece: Piece) => (piece.kind === 'archive' ? 'archive : fait réel, sourcé' : 'souvenir du futur : imaginé')

// Le lien qui ouvre le musée devant cette pièce (le site lit `station` et y conduit l'embarcation).
export const lienDe = (origine: string, id: string) => `${origine}/?sansintro&station=${encodeURIComponent(id)}`

// Sans accents ni majuscules : « energie » trouve « Énergie ».
const simple = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export type Resume = { id: string; annee: number; titre: string; genre: string; theme: string; cartel: string; lien: string }

export const resumer = (piece: Piece, origine: string): Resume => ({
  id: piece.id,
  annee: piece.year,
  titre: piece.title,
  genre: genreDe(piece),
  theme: THEMES[piece.theme],
  cartel: piece.cartel,
  lien: lienDe(origine, piece.id),
})

export type Criteres = { texte?: string; anneeMin?: number; anneeMax?: number; genre?: string; theme?: string; limite?: number }

// Les pièces qui répondent aux critères. Chaque mot du texte doit se trouver quelque part dans la pièce ;
// celles dont le titre contient un mot passent devant, puis on suit l'ordre des années.
export function chercher({ texte = '', anneeMin = 0, anneeMax = 9999, genre, theme, limite = 8 }: Criteres, origine: string): Resume[] {
  const mots = simple(texte).split(/[^a-z0-9]+/).filter((mot) => mot.length > 1)
  return PIECES.filter((piece) => piece.year >= anneeMin && piece.year <= anneeMax)
    .filter((piece) => !genre || piece.kind === genre)
    .filter((piece) => !theme || piece.theme === theme)
    .map((piece) => {
      const titre = simple(piece.title)
      const tout = simple(
        [piece.title, piece.cartel, piece.story, piece.who, THEMES[piece.theme], FAMILLES[piece.famille], ...piece.faits.flatMap((fait) => [fait.titre, fait.texte])].join(' '),
      )
      return { piece, trouve: mots.every((mot) => tout.includes(mot)), poids: mots.filter((mot) => titre.includes(mot)).length }
    })
    .filter(({ trouve }) => trouve)
    .sort((a, b) => b.poids - a.poids || a.piece.year - b.piece.year)
    .slice(0, limite)
    .map(({ piece }) => resumer(piece, origine))
}

// Tout ce que le site sait d'une pièce : son cartel, son histoire, ses faits et ses sources.
export function ficheDe(piece: Piece, origine: string) {
  return {
    ...resumer(piece, origine),
    famille: FAMILLES[piece.famille],
    histoire: piece.story,
    qui: piece.who,
    faits: piece.faits.map((fait) => ({ titre: fait.titre, texte: fait.texte, ...(fait.source ? { source: fait.source.url } : {}) })),
    // Une archive a sa source ; un souvenir du futur dit de quel fait réel de 2026 il part.
    ...(piece.kind === 'archive'
      ? { source: { titre: piece.source.label, adresse: piece.source.url } }
      : { point_de_depart_reel: { fait: piece.seed.text, titre: piece.seed.source.label, adresse: piece.seed.source.url } }),
  }
}
