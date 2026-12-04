import type { Rect } from '../casse-site/physique'
import { prng } from '../musee/hasard'
import { etiquette, type Memoire } from './periodes'

// Un niveau du rail : les cartels des souvenirs de la période, recouverts par l'anomalie.
// Chaque brique couvre un morceau de texte (quelques mots). La casser rend ces mots lisibles :
// le texte se révèle au fil des coups, comme dans le jeu de Marie.

export type Mesure = (texte: string, taille: number, gras: boolean) => number
export type Genre = 'etiquette' | 'titre' | 'texte'
export type Brique = Rect & {
  cartel: number
  vivante: boolean
  texte: string
  // Le même morceau, brouillé par l'anomalie : c'est ce qu'on voit tant que la brique tient.
  brouille: string
  genre: Genre
  taille: number
  gras: boolean
  // Où s'écrit le texte : son abscisse et sa ligne de base.
  tx: number
  base: number
}
export type Cartel = { memoire: Memoire; rect: Rect; total: number; restantes: number; libere: boolean }
export type Niveau = { cartels: Cartel[]; briques: Brique[] }

type Style = { taille: number; gras: boolean; interligne: number; max: number; morceau: number }
export type Gabarit = { compact: boolean; marge: number; haut: number; ecart: number; interieur: number; styles: Record<Genre, Style> }

// Deux gabarits : les cartels côte à côte sur un grand écran, empilés sur un téléphone.
// `max` : les lignes gardées ; `morceau` : les caractères au plus sous une même brique.
export function gabarit(l: number): Gabarit {
  return l < 720
    ? {
        compact: true,
        marge: 12,
        haut: 10,
        ecart: 8,
        interieur: 8,
        styles: {
          etiquette: { taille: 10, gras: true, interligne: 15, max: 1, morceau: 40 },
          titre: { taille: 15, gras: true, interligne: 19, max: 2, morceau: 12 },
          texte: { taille: 12, gras: false, interligne: 16, max: 3, morceau: 18 },
        },
      }
    : {
        compact: false,
        marge: 36,
        haut: 30,
        ecart: 22,
        interieur: 16,
        styles: {
          etiquette: { taille: 13, gras: true, interligne: 20, max: 1, morceau: 40 },
          titre: { taille: 25, gras: true, interligne: 31, max: 2, morceau: 14 },
          texte: { taille: 17, gras: false, interligne: 24, max: 5, morceau: 22 },
        },
      }
}

// Coupe un texte en lignes qui tiennent dans la largeur, mot par mot.
// S'il en faut plus que `max`, la dernière ligne gardée finit par « … ».
export function couper(texte: string, largeur: number, taille: number, gras: boolean, mesurer: Mesure, max: number): string[] {
  const lignes: string[] = []
  let ligne = ''
  for (const mot of texte.split(/\s+/).filter(Boolean)) {
    const essai = ligne ? `${ligne} ${mot}` : mot
    if (!ligne || mesurer(essai, taille, gras) <= largeur) {
      ligne = essai
      continue
    }
    lignes.push(ligne)
    ligne = mot
  }
  if (ligne) lignes.push(ligne)
  if (lignes.length <= max) return lignes
  const gardees = lignes.slice(0, max)
  let derniere = gardees[max - 1]
  while (derniere.length > 1 && mesurer(`${derniere}…`, taille, gras) > largeur) derniere = derniere.slice(0, -1).trimEnd()
  gardees[max - 1] = `${derniere}…`
  return gardees
}

// Regroupe les mots d'une ligne en morceaux d'au plus `max` caractères (un mot trop long reste entier).
export function morceaux(ligne: string, max: number): string[] {
  const sortie: string[] = []
  let courant = ''
  for (const mot of ligne.split(' ').filter(Boolean)) {
    const essai = courant ? `${courant} ${mot}` : mot
    if (courant && essai.length > max) {
      sortie.push(courant)
      courant = mot
    } else courant = essai
  }
  if (courant) sortie.push(courant)
  return sortie
}

// L'anomalie : chaque caractère devient un glyphe de signal brouillé, toujours le même pour une même brique.
const GLYPHES = '█▓▒░#%&@$*<>'
export function brouiller(texte: string, graine: number) {
  const hasard = prng(graine + 1)
  return Array.from(texte, (c) => (c === ' ' ? ' ' : GLYPHES[Math.floor(hasard() * GLYPHES.length)])).join('')
}

export function construireNiveau(memoires: readonly Memoire[], l: number, mesurer: Mesure): Niveau {
  const g = gabarit(l)
  const n = Math.max(1, memoires.length)
  const largeur = g.compact ? l - 2 * g.marge : (l - 2 * g.marge - g.ecart * (n - 1)) / n
  const cartels: Cartel[] = []
  const briques: Brique[] = []
  let suivant = g.haut
  memoires.forEach((memoire, i) => {
    const x = g.compact ? g.marge : g.marge + i * (largeur + g.ecart)
    const haut = g.compact ? suivant : g.haut
    const premiere = briques.length
    let curseur = haut + g.interieur
    const blocs: [Genre, string][] = [
      ['etiquette', etiquette(memoire)],
      ['titre', memoire.titre],
      ['texte', memoire.texte],
    ]
    for (const [genre, texte] of blocs) {
      const s = g.styles[genre]
      for (const ligne of couper(texte, largeur - 2 * g.interieur, s.taille, s.gras, mesurer, s.max)) {
        const base = curseur + s.taille
        const espace = mesurer(' ', s.taille, s.gras)
        let tx = x + g.interieur
        for (const bout of morceaux(ligne, s.morceau)) {
          const w = mesurer(bout, s.taille, s.gras)
          const index = briques.length
          briques.push({ x: tx - 2, y: base - s.taille, l: w + 4, h: s.taille * 1.3, cartel: i, vivante: true, texte: bout, brouille: brouiller(bout, index), genre, taille: s.taille, gras: s.gras, tx, base })
          tx += w + espace
        }
        curseur += s.interligne
      }
      if (genre !== 'texte') curseur += 4
    }
    const hauteur = curseur - haut + g.interieur
    const total = briques.length - premiere
    cartels.push({ memoire, rect: { x, y: haut, l: largeur, h: hauteur }, total, restantes: total, libere: false })
    suivant += hauteur + g.ecart
  })
  return { cartels, briques }
}
