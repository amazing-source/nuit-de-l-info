import { vi } from 'vitest'
import type { Brique, Cartel, Niveau } from '../niveau'
import type { Commande, Fabrique } from '../partie'
import type { Memoire } from '../periodes'

// Des niveaux de test, posés à la main : des cartels faits de briques de 40 × 20 alignées.
export const memoire = (id: string, reel = true, annee = 2007): Memoire => ({
  id,
  annee,
  reel,
  titre: `Titre ${id}`,
  texte: `Texte ${id}`,
  source: { label: `Source ${id}`, url: `https://exemple.org/${id}` },
})

export function niveau(cartels: { memoire: Memoire; n: number; x: number; y: number }[]): Niveau {
  const briques: Brique[] = []
  const liste: Cartel[] = cartels.map((c, i) => {
    for (let k = 0; k < c.n; k++) {
      briques.push({ x: c.x + k * 40, y: c.y, l: 40, h: 20, cartel: i, vivante: true, texte: `mot${k}`, brouille: '▓▓▓▓', genre: 'texte', taille: 14, gras: false, tx: c.x + k * 40, base: c.y + 14 })
    }
    return { memoire: c.memoire, rect: { x: c.x, y: c.y, l: c.n * 40, h: 20 }, total: c.n, restantes: c.n, libere: false }
  })
  return { cartels: liste, briques }
}

export const fabrique =
  (niveaux: (() => Niveau)[], duree = 30): Fabrique =>
  (etape) => ({ niveau: niveaux[etape](), duree })

export const REPOS: Commande = { cible: null, axe: 0, lancer: false, rappel: false }

// Un faux contexte 2D : il note chaque appel, avec la couleur de remplissage du moment.
export function fauxPinceau() {
  const appels: { nom: string; args: unknown[]; style: unknown }[] = []
  const ctx: Record<string, unknown> = { fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'start', textBaseline: 'alphabetic' }
  for (const nom of ['fillRect', 'strokeRect', 'fillText', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'save', 'restore', 'rect', 'clip', 'setTransform']) {
    ctx[nom] = (...args: unknown[]) => {
      appels.push({ nom, args, style: ctx.fillStyle })
    }
  }
  // Chaque caractère fait la moitié de la taille de la police.
  ctx.measureText = (texte: string) => ({ width: texte.length * Number.parseFloat(String(ctx.font).split(' ')[1]) * 0.5 })
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    appels,
    textes: () => appels.filter((a) => a.nom === 'fillText').map((a) => String(a.args[0])),
    vider: () => {
      appels.length = 0
    },
  }
}

export const touche = (key: string, extra: { repeat?: boolean } = {}) => ({ key, repeat: false, preventDefault: vi.fn(), ...extra })
