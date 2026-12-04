import type { Piece } from '../musee/data/pieces'

// ANOMALIE 2046 : le casse-briques de Marie (PR #79), corrigé par Omar, repris dans le musée aux couleurs de Capgemini.
// En 2046, une anomalie corrompt les archives : quarante ans de découvertes deviennent illisibles.
// Le rail du temps traverse six périodes ; dans chacune, on casse la corruption pour rendre leurs mots aux cartels.
export type Periode = { debut: number; fin: number; nom: string; duree: number }

// Les six périodes et leurs noms viennent du jeu de Marie. `duree` : les secondes de jeu actif de la période.
export const PERIODES: readonly Periode[] = [
  { debut: 2006, fin: 2010, nom: 'Les interfaces prennent vie.', duree: 38 },
  { debut: 2011, fin: 2015, nom: 'Cap sur Mars.', duree: 38 },
  { debut: 2016, fin: 2020, nom: 'Au-delà du visible.', duree: 40 },
  { debut: 2021, fin: 2026, nom: 'Décoder l’invisible.', duree: 42 },
  { debut: 2027, fin: 2035, nom: 'Apprendre ensemble.', duree: 40 },
  { debut: 2036, fin: 2046, nom: 'Réhabiter la Terre.', duree: 44 },
]

// Un souvenir à libérer : une pièce du musée, réelle (archive) ou imaginée (souvenir du futur), avec sa source.
export type Memoire = { id: string; annee: number; reel: boolean; titre: string; texte: string; source: { label: string; url: string } }

// Les pièces du musée qui tombent dans la période, dans l'ordre du parcours. Trois au plus : leurs cartels restent lisibles.
export function memoiresDe(periode: Periode, pieces: readonly Piece[], max = 3): Memoire[] {
  return pieces
    .filter((piece) => piece.year >= periode.debut && piece.year <= periode.fin)
    .slice(0, max)
    .map((piece) => ({
      id: piece.id,
      annee: piece.year,
      reel: piece.kind === 'archive',
      titre: piece.title,
      texte: piece.cartel,
      source: piece.kind === 'archive' ? piece.source : piece.seed.source,
    }))
}

// Le musée dit toujours ce qui est vrai et ce qui est imaginé.
export const etiquette = (m: Memoire) => `${m.annee} · ${m.reel ? 'Réel' : 'Fiction'}`
