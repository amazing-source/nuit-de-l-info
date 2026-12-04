// Les dix cartes de la Maison, par leur identifiant. À part, sans rien d'autre : la page du musée
// en a besoin dès son ouverture (pour réappliquer les cartes gardées), bien avant la salle des jeux.
export const CARD_IDS = [
  'cartel-geant',
  'lecture-facile',
  'contraste-royal',
  'pleine-lumiere',
  'visite-lente',
  'salle-calme',
  'temps-suspendu',
  'grandes-portes',
  'fil-d-ariane',
  'audioguide',
] as const

export type CardId = (typeof CARD_IDS)[number]

export const isCardId = (value: unknown): value is CardId => CARD_IDS.includes(value as CardId)
