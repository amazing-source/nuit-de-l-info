// Le score du casse-site. Une « série » = les briques cassées sans que la balle retouche la raquette.
// Plus la série est longue, plus chaque brique rapporte, et plus la note qu'elle joue est aiguë.
export const BASE = { mot: 10, point: 15, bouton: 50, date: 500 } as const

// Le multiplicateur monte d'un cran toutes les quatre briques, jusqu'à × 8.
export const multiplicateur = (serie: number) => Math.min(8, 1 + Math.floor(Math.max(0, serie - 1) / 4))

export const points = (genre: keyof typeof BASE, serie: number) => BASE[genre] * multiplicateur(serie)

// Une gamme pentatonique majeure : n'importe quelle suite de notes y sonne juste.
const GAMME = [0, 2, 4, 7, 9]

// La note d'une série : elle grimpe d'un degré par brique, sur trois octaves, puis reste en haut.
export function note(serie: number) {
  const degre = Math.min(15, Math.max(0, serie - 1))
  const demiTons = GAMME[degre % 5] + 12 * Math.floor(degre / 5)
  return 392 * 2 ** (demiTons / 12)
}

// La netteté de la page, comme celle d'un souvenir du musée : la part des briques encore debout.
export function nettete(briques: readonly { vivante: boolean }[]) {
  if (briques.length === 0) return 0
  return briques.filter((b) => b.vivante).length / briques.length
}

// Le verdict de fin de partie, dans les mots du musée.
export function mention(gagne: boolean, secondes: number, serieMax: number) {
  if (!gagne) return 'La mémoire a tenu.'
  if (secondes < 45 || serieMax >= 25) return 'Amnésie foudroyante.'
  if (secondes < 100) return 'Trou de mémoire.'
  return 'Oubli laborieux.'
}

// 1234567 → « 1 234 567 », avec des espaces fines insécables.
export function milliers(n: number) {
  const chiffres = String(Math.round(n))
  let sortie = ''
  for (let i = 0; i < chiffres.length; i++) {
    if (i > 0 && (chiffres.length - i) % 3 === 0) sortie += ' '
    sortie += chiffres[i]
  }
  return sortie
}
