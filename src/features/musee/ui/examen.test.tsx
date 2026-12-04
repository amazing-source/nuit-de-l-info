import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

// Examiner une pièce de près : le bouton posé sur la sphère, puis les faits divers autour d'elle.
// La page est rendue en HTML, comme le ferait un serveur. Pour « cliquer », on garde les boutons que le composant
// a créés pendant le rendu (leur type et leurs propriétés, dont onClick) et on appelle ce qu'ils déclenchent.
type Element = { type: string; props: Record<string, unknown> & { children?: ReactNode } }

function retenirLesElements() {
  const elements: Element[] = []
  const espion =
    (vrai: (...args: unknown[]) => unknown) =>
    (type: unknown, props: Element['props'], ...reste: unknown[]) => {
      if (typeof type === 'string') elements.push({ type, props })
      return vrai(type, props, ...reste)
    }
  vi.doMock('react/jsx-dev-runtime', async (original) => {
    const vrai = await original<Record<string, (...args: unknown[]) => unknown>>()
    return { ...vrai, jsxDEV: espion(vrai.jsxDEV) }
  })
  vi.doMock('react/jsx-runtime', async (original) => {
    const vrai = await original<Record<string, (...args: unknown[]) => unknown>>()
    return { ...vrai, jsx: espion(vrai.jsx), jsxs: espion(vrai.jsxs) }
  })
  return elements
}

// Le texte d'un élément et de ses enfants.
const lire = (enfant: unknown): string => {
  if (typeof enfant === 'string' || typeof enfant === 'number') return String(enfant)
  if (Array.isArray(enfant)) return enfant.map(lire).join('')
  if (enfant && typeof enfant === 'object' && 'props' in enfant) return lire((enfant as { props: { children?: unknown } }).props.children)
  return ''
}
const bouton = (elements: Element[], texte: string) => {
  const trouve = elements.filter((element) => element.type === 'button' && lire(element.props.children).includes(texte)).at(-1)
  if (!trouve) throw new Error(`pas de bouton « ${texte} »`)
  return trouve.props.onClick as () => void
}

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const elements = retenirLesElements()
  vi.doMock('../sfx', () => ({ sonExamen: vi.fn(), sonFait: vi.fn(), chime: vi.fn() }))
  const [{ default: Examen, Viseur }, { useVisit }, stops] = await Promise.all([import('./Examen'), import('../state'), import('../data/stops')])
  const rendre = (noeud: ReactNode) => {
    elements.length = 0
    // Un rendu serveur lit l'état de départ du magasin (getInitialState) : on y recopie l'état du moment.
    Object.assign(useVisit.getInitialState(), useVisit.getState())
    return renderToStaticMarkup(noeud)
  }
  return { Examen, Viseur, useVisit, rendre, elements, ...stops }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('react/jsx-dev-runtime')
  vi.doUnmock('react/jsx-runtime')
  vi.doUnmock('../sfx')
})

const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const compter = (html: string, motif: RegExp) => (html.match(motif) ?? []).length

describe('le bouton « Examiner » posé sur la sphère', () => {
  it('n’apparaît qu’à l’arrêt devant une pièce, caché aux lecteurs d’écran qui ont celui du cartel', async () => {
    const { Viseur, useVisit, rendre } = await charger()
    expect(rendre(<Viseur />)).toBe('')
    useVisit.getState().setActive(1)
    const html = rendre(<Viseur />)
    expect(html).toContain('Examiner')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('tabindex="-1"')
    // Il attend que la scène dise où est la pièce à l'écran pour se montrer.
    expect(html).toContain('data-visible="false"')
  })

  it('disparaît en roulant, pendant l’examen, et devant un souvenir effacé', async () => {
    const { Viseur, useVisit, rendre, STOPS, PRESENT } = await charger()
    useVisit.getState().setActive(1)
    useVisit.getState().setEnRoute(true)
    expect(rendre(<Viseur />)).toBe('')
    useVisit.getState().setEnRoute(false)
    useVisit.getState().examiner()
    expect(rendre(<Viseur />)).toBe('')
    useVisit.getState().setActive(PRESENT + 1)
    const stop = STOPS[PRESENT + 1]
    if (stop.kind !== 'piece') throw new Error('pièce attendue')
    expect(rendre(<Viseur />)).toContain('Examiner')
    useVisit.setState({ etat: { ...useVisit.getState().etat, [stop.piece.id]: 'efface' } })
    expect(rendre(<Viseur />)).toBe('')
  })

  it('ouvre l’examen de la pièce quand on le clique', async () => {
    const { Viseur, useVisit, rendre, elements } = await charger()
    useVisit.getState().setActive(1)
    rendre(<Viseur />)
    bouton(elements, 'Examiner')()
    expect(useVisit.getState().examen).toBe(true)
  })
})

describe('les gros plans des cartes', () => {
  it('existent pour chaque pièce : une bande de quatre détails de 40 pixels', async () => {
    const { existsSync, readFileSync } = await import('node:fs')
    const { PIECES } = await import('../data/pieces')
    for (const piece of PIECES) {
      const fichier = `public/vignettes/${piece.id}.png`
      expect(existsSync(fichier), fichier).toBe(true)
      // L'en-tête PNG donne la largeur et la hauteur (octets 16 à 23).
      const entete = readFileSync(fichier)
      expect([entete.readUInt32BE(16), entete.readUInt32BE(20)]).toEqual([160, 40])
    }
  })
})

describe('l’examen d’une archive', () => {
  it('ne montre rien tant qu’on n’examine pas', async () => {
    const { Examen, useVisit, rendre } = await charger()
    useVisit.getState().setActive(1)
    expect(rendre(<Examen />)).toBe('')
  })

  it('donne l’année, le titre et chaque fait divers avec sa source, un par un', async () => {
    const { Examen, useVisit, rendre, STOPS } = await charger()
    const stop = STOPS[1]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'archive') throw new Error('la première pièce doit être une archive')
    useVisit.getState().setActive(1)
    useVisit.getState().examiner()
    const html = rendre(<Examen />)
    const lu = texte(html)
    expect(html).toContain('aria-labelledby="titre-examen"')
    expect(lu).toContain(String(stop.piece.year))
    expect(lu).toContain('Archive, réel')
    expect(html).toContain('aria-label="Faits divers sur cette pièce"')
    expect(compter(html, /class="fait"/g)).toBe(stop.piece.faits.length)
    for (const fait of stop.piece.faits) if (fait.source) expect(html).toContain(`href="${fait.source.url}"`)
    // Chaque fait est une carte, avec son gros plan de la pièce (décoratif) : le n-ième des détails de sa bande.
    expect(html).toContain(`--vignettes:url(/vignettes/${stop.piece.id}.png)`)
    expect(compter(html, /<span aria-hidden="true" class="fait-detail"><\/span>/g)).toBe(stop.piece.faits.length)
    expect(html).toContain('--detail:0')
    expect(lu).toContain(`Détail 1/${stop.piece.faits.length}`)
    // Chaque fait arrive un peu après le précédent.
    expect(html).toContain('--delai:0.75s')
    if (stop.piece.faits.length > 1) expect(html).toContain('--delai:1.17s')
    expect(lu).toContain('Revenir à bord')
    expect(lu).toContain('Bougez la souris pour tourner autour')
  })

  it('dit de glisser le doigt sur un écran tactile', async () => {
    const { Examen, useVisit, rendre } = await charger({ touch: true })
    useVisit.getState().setActive(1)
    useVisit.getState().examiner()
    expect(texte(rendre(<Examen />))).toContain('Glissez pour tourner autour')
  })

  it('ramène à bord avec le bouton « Revenir à bord »', async () => {
    const { Examen, useVisit, rendre, elements } = await charger()
    useVisit.getState().setActive(1)
    useVisit.getState().examiner()
    rendre(<Examen />)
    bouton(elements, 'Revenir à bord')()
    expect(useVisit.getState().examen).toBe(false)
    expect(rendre(<Examen />)).toBe('')
  })
})

describe('l’examen d’un souvenir du futur', () => {
  it('dit qu’il est imaginé, et finit par le fait réel de 2026 dont il part, avec sa source', async () => {
    const { Examen, useVisit, rendre, STOPS, PRESENT } = await charger()
    const stop = STOPS[PRESENT + 1]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'souvenir') throw new Error('souvenir attendu')
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().examiner()
    const html = rendre(<Examen />)
    const lu = texte(html)
    expect(lu).toContain('Souvenir imaginé')
    expect(html).toContain('aria-label="Éclats de ce souvenir"')
    expect(compter(html, /class="fait( fait-reel)?"/g)).toBe(stop.piece.faits.length + 1)
    expect(lu).toContain('Déjà réel en 2026')
    expect(html).toContain(`href="${stop.piece.seed.source.url}"`)
  })
})
