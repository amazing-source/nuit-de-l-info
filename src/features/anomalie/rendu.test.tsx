import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../test/navigateur'
import { memoire } from './test/niveaux'

// L'habillage d'ANOMALIE 2046, rendu en HTML sans navigateur.
type Vues = typeof import('./Anomalie')
type Seance = typeof import('./session')
let v: Vues
let s: Seance

beforeEach(async () => {
  fauxNavigateur()
  s = await import('./session')
  v = await import('./Anomalie')
})
afterEach(() => vi.unstubAllGlobals())

const etat = (extra: Partial<ReturnType<Seance['useAnomalie']['getState']>> = {}) => ({ ...s.useAnomalie.getState(), ouvert: true, ...extra })
const rendre = (extra: Partial<ReturnType<Seance['useAnomalie']['getState']>> = {}) => renderToStaticMarkup(<v.Ecran etat={etat(extra)} />)
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('ANOMALIE 2046 à l’écran', () => {
  it('ne montre rien tant que le jeu est fermé, puis une boîte de dialogue titrée', () => {
    expect(renderToStaticMarkup(<v.default />)).toBe('')
    // Un rendu serveur lit l'état de départ du magasin : on l'ouvre là.
    Object.assign(s.useAnomalie.getInitialState(), { ouvert: true })
    const html = renderToStaticMarkup(<v.default />)
    expect(html).toContain('<dialog class="anomalie" aria-labelledby="anomalie-titre">')
    Object.assign(s.useAnomalie.getInitialState(), { ouvert: false })
  })

  it('l’accueil raconte l’anomalie, donne les règles, crédite Marie et Omar, et lance le rail', () => {
    const html = rendre()
    const lu = texte(html)
    expect(lu).toContain('Une anomalie corrompt les archives du musée.')
    expect(lu).toContain('Lancer le rail')
    expect(lu).toContain('Un jeu de Marie, corrigé par Omar')
    expect(lu).toContain('Étape 1 / 6')
    expect(lu).toContain('2006–2010')
    expect(html).toContain('role="img"')
    expect(lu).not.toContain('Pause')
  })

  it('en jeu, le bandeau suit le score, les vies, le temps et la charge du rappel', () => {
    const html = rendre({ ecran: 'jeu', score: 12345, vies: 2, temps: 17, charge: 6, etape: 3 })
    const lu = texte(html)
    expect(html).toContain('12\u202f345')
    expect(html).toContain('●●○')
    expect(lu).toContain('17')
    expect(html).toContain('data-pret="true"')
    expect(lu).toContain('2021–2026')
    expect(lu).toContain('Pause')
    expect(lu).not.toContain('Lancer le rail')
  })

  it('la pause propose de reprendre ou de recommencer', () => {
    const lu = texte(rendre({ ecran: 'jeu', pause: true }))
    expect(lu).toContain('Le rail est immobile.')
    expect(lu).toContain('Recommencer')
  })

  it('le bilan liste les archives retrouvées avec leurs sources, et celles restées corrompues', () => {
    const html = rendre({ ecran: 'fin', phase: 'gagne', score: 900, serieMax: 12, liberes: [memoire('a'), memoire('b', false, 2033)], manques: [memoire('c')] })
    const lu = texte(html)
    expect(lu).toContain('La mémoire est restaurée.')
    expect(lu).toContain('2 / 3')
    expect(html).toContain('href="https://exemple.org/a"')
    expect(html).toContain('data-reel="false"')
    expect(lu).toContain('2033 · Fiction')
    expect(lu).toContain('Restées corrompues')
    expect(lu).toContain('Revenir au musée')
    const perdu = texte(rendre({ ecran: 'fin', phase: 'perdu' }))
    expect(perdu).toContain('L’anomalie l’emporte, cette fois.')
    expect(perdu).not.toContain('Archives retrouvées')
  })

  it('annonce aux lecteurs d’écran ce que la partie fait', () => {
    const html = rendre({ ecran: 'jeu', annonce: 'Souvenir libéré : 2007 · Réel, Titre a.' })
    expect(html).toContain('role="status" aria-live="polite">Souvenir libéré : 2007 · Réel, Titre a.</p>')
  })
})
