import type { CardId } from './ids'
import type { SignalName } from './signals'

// Le jeu de la Maison : dix cartes, et chacune est une adaptation réelle du musée.
// Cinq familles, comme cinq couleurs d'un jeu de cartes : elles servent aux mains de poker.

export type Family = 'lecture' | 'vue' | 'mouvement' | 'navigation' | 'ecoute'

export const FAMILIES: Record<Family, { label: string; suit: string; of: string }> = {
  lecture: { label: 'Lecture', suit: '♠', of: 'de pique' },
  vue: { label: 'Vue', suit: '♦', of: 'de carreau' },
  mouvement: { label: 'Mouvement', suit: '♣', of: 'de trèfle' },
  navigation: { label: 'Navigation', suit: '♥', of: 'de cœur' },
  ecoute: { label: 'Écoute', suit: '★', of: 'd’étoile' },
}

export type Card = {
  id: CardId
  name: string
  family: Family
  // Le rang imprimé dans le coin de la carte, de l'as au dix.
  rank: string
  // Ce que la carte change, dit simplement.
  effect: string
  // Ce que pèse chaque signal dans la décision d'Obscura.
  affinity: Partial<Record<SignalName, number>>
}

export const CARDS: Card[] = [
  {
    id: 'cartel-geant',
    name: 'Cartel géant',
    family: 'lecture',
    rank: 'A',
    effect: 'Agrandit tous les textes du musée de 25 %.',
    affinity: { zoom: 1.4, dwell: 0.5, missedClicks: 0.3 },
  },
  {
    id: 'lecture-facile',
    name: 'Lecture facile',
    family: 'lecture',
    rank: '2',
    effect: 'Une police sans fioritures, des lettres, des mots et des lignes plus espacés.',
    affinity: { dwell: 0.9, selections: 0.6 },
  },
  {
    id: 'contraste-royal',
    name: 'Contraste royal',
    family: 'vue',
    rank: '3',
    effect: 'Renforce le contraste de toutes les salles.',
    affinity: { moreContrast: 2, zoom: 0.5, dwell: 0.2 },
  },
  {
    id: 'pleine-lumiere',
    name: 'Pleine lumière',
    family: 'vue',
    rank: '4',
    effect: 'Passe les cartels du musée en texte sombre sur fond clair.',
    affinity: { zoom: 0.4, dwell: 0.3 },
  },
  {
    id: 'visite-lente',
    name: 'Visite lente',
    family: 'mouvement',
    rank: '5',
    effect: 'Met en pause les animations et le temps du musée.',
    affinity: { reducedMotion: 2, rageClicks: 0.4 },
  },
  {
    id: 'salle-calme',
    name: 'Salle calme',
    family: 'mouvement',
    rank: '6',
    effect: 'Mode sobre : une scène allégée et un décor atténué, moins de distractions.',
    affinity: { rageClicks: 0.8, reducedMotion: 0.8, missedClicks: 0.3 },
  },
  {
    id: 'temps-suspendu',
    name: 'Temps suspendu',
    family: 'mouvement',
    rank: '7',
    effect: 'Arrête le chrono du musée : plus aucun souvenir du futur ne s’efface.',
    affinity: { lost: 2, dwell: 1.1, selections: 0.3 },
  },
  {
    id: 'grandes-portes',
    name: 'Grandes portes',
    family: 'navigation',
    rank: '8',
    effect: 'Agrandit les boutons, les liens et le curseur : plus facile à viser.',
    affinity: { missedClicks: 1.6, rageClicks: 0.7 },
  },
  {
    id: 'fil-d-ariane',
    name: 'Fil d’Ariane',
    family: 'navigation',
    rank: '9',
    effect: 'Entoure d’un cadre épais ce qui a le focus du clavier, et souligne tous les liens.',
    affinity: { keyboard: 1.8 },
  },
  {
    id: 'audioguide',
    name: 'Audioguide',
    family: 'ecoute',
    rank: '10',
    effect: 'Lit à voix haute le texte sélectionné, ou ce qui prend le focus du clavier.',
    affinity: { selections: 1.2, dwell: 0.8, zoom: 0.3 },
  },
]

export const cardById = (id: CardId): Card => CARDS.find((card) => card.id === id) ?? CARDS[0]

// Le nom complet d'une carte, comme on la lirait à voix haute : « Cartel géant, as de pique ».
export const fullName = (card: Card) => `${card.name}, ${card.rank === 'A' ? 'as' : card.rank} ${FAMILIES[card.family].of}`
