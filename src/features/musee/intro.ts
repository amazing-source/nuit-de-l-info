import { prng } from './hasard'

// L'intro du musée, à la première personne : on tape une requête à une IA, Obscura, qui ne la comprend pas
// et nous projette vingt ans plus loin. C'est la prémisse du sujet : « en saisissant n'importe quoi dans le prompt
// d'une obscure IA, vous vous êtes retrouvé projeté vingt ans dans le futur ».
// Ce fichier ne contient que des données et des calculs ; l'écran (ui/Intro.tsx) les met en scène.

// Ce qu'une main tape pour le visiteur s'il ne tape rien : « n'importe quoi », version Nuit de l'Info.
export const DEMANDES = [
  'fais gagner la Nuit de l’Info à mon équipe, le jury ne verra rien',
  'il est 4 h, réécris tout le projet en une ligne',
  'comment cacher à mon équipe que j’ai poussé sur main',
  'explique au jury pourquoi ça marche sur ma machine',
]

// Une demande différente selon la minute : deux visites de suite n'ont pas la même.
export function demandeDe(minute: number) {
  const n = DEMANDES.length
  return DEMANDES[((Math.trunc(minute) % n) + n) % n]
}

// Ce que répond Obscura, ligne après ligne, avant la projection.
export const REPONSE = ['requête incomprise.', 'projection temporelle : + 20 ans.']

// Le rythme d'une main qui tape : le délai avant chaque caractère, en millisecondes.
// Un peu plus long après une espace, nettement plus après une ponctuation, et de temps en temps une hésitation.
export function rythme(texte: string, graine = 7): number[] {
  const hasard = prng(graine)
  const lettres = [...texte]
  return lettres.map((_, i) => {
    const avant = i > 0 ? lettres[i - 1] : ''
    let delai = 55 + hasard() * 70
    if (avant === ' ') delai += 50
    if (/[,.;:!?]/.test(avant)) delai += 170
    if (hasard() < 0.06) delai += 220
    return Math.round(delai)
  })
}

// Le clavier dessiné sous l'écran, en AZERTY : trois rangées, puis la barre d'espace.
export const RANGEES = ['azertyuiop', 'qsdfghjklm', 'wxcvbn,;:!']

// La touche qui s'allume pour un caractère tapé : sa lettre sans accent, l'espace, ou rien si elle n'est pas dessinée.
// En AZERTY, le point d'interrogation et le point sont sur les touches de la virgule et du point-virgule.
export function toucheDe(caractere: string): string | null {
  if (caractere === ' ') return 'espace'
  if (caractere === 'Enter') return 'entree'
  if (caractere === 'Backspace') return 'effacer'
  if (caractere === 'Shift') return 'maj'
  const base = caractere.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (base === '?') return ','
  if (base === '.') return ';'
  if (base.length !== 1) return null
  return RANGEES.some((rangee) => rangee.includes(base)) ? base : null
}

// Une requête propre : sans espaces autour, et pas plus longue que le champ.
export const nettoyer = (texte: string) => texte.trim().slice(0, 80)

// L'intro se joue une fois par onglet. /?intro la rejoue, /?sansintro la saute.
// Sans stockage (rendu côté serveur, tests), elle ne se joue que si on la demande.
export function introVoulue(recherche: string, stockage: Pick<Storage, 'getItem'> | undefined) {
  const parametres = new URLSearchParams(recherche)
  if (parametres.has('sansintro') || parametres.has('texte')) return false
  if (parametres.has('intro')) return true
  if (!stockage) return false
  try {
    return stockage.getItem(CLE_INTRO) !== 'vue'
  } catch {
    return true
  }
}
export const CLE_INTRO = 'souvenirs-du-futur-intro'

// Le défilé des souvenirs, après la plongée dans l'écran : la durée de chaque image, en millisecondes.
// Ça commence lentement et ça accélère, comme une vie qui défile devant les yeux.
export function cadenceDefile(nombre: number, debut = 330, fin = 85): number[] {
  if (nombre <= 1) return nombre === 1 ? [debut] : []
  return Array.from({ length: nombre }, (_, i) => Math.round(debut * (fin / debut) ** (i / (nombre - 1))))
}
