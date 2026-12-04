import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fausseSeance } from './test/page'

// L'habillage du casse-site, rendu en HTML sans navigateur : le bouton d'entrée, le bandeau, l'écran de fin.
type Composants = typeof import('./CasseSite')
type Seance = typeof import('./session')
let c: Composants
let m: Seance

beforeEach(async () => {
  fausseSeance()
  m = await import('./session')
  c = await import('./CasseSite')
})
afterEach(() => vi.unstubAllGlobals())

const rendre = (etat: Partial<ReturnType<Seance['useCasse']['getState']>>) => {
  m.useCasse.setState(etat)
  // Un rendu serveur lit l'état de départ du magasin (getInitialState) : on y recopie l'état du moment.
  Object.assign(m.useCasse.getInitialState(), m.useCasse.getState())
  return renderToStaticMarkup(<c.default />)
}

const resultat = { gagne: true, score: 12345, secondes: 48, serieMax: 31, reste: 0, mention: 'Trou de mémoire.', record: 20000, nouveau: false }

describe('l’entrée du casse-site', () => {
  it('ne montre rien tant que le musée n’est pas posé devant une station', () => {
    expect(rendre({ pret: false })).toBe('')
  })

  it('propose alors de casser la page, avec son raccourci', () => {
    const html = rendre({ pret: true })
    expect(html).toContain('<button')
    expect(html).toContain('Casser cette page')
    expect(html).toContain('touche B')
  })
})

describe('le jeu ouvert', () => {
  it('est une boîte de dialogue avec la toile, la netteté de la page, le score, la série et les balles', () => {
    const html = rendre({ ouvert: true, etape: 'jeu', service: false, score: 1234, serie: 5, vies: 2, nettete: 0.634 })
    expect(html).toContain('<dialog')
    expect(html).toContain('<canvas')
    expect(html).toContain('aria-valuenow="63"')
    expect(html).toContain('width:63%')
    expect(html).toContain('1\u202f234')
    expect(html).toContain('série 5')
    expect(html).toContain('2 balles en réserve')
    expect(html.split('casse-vie-perdue')).toHaveLength(2)
    expect(html).toContain('Quitter le casse-site')
    expect(html).not.toContain('lancer la balle')
  })

  it('dit comment lancer la balle, avec le conseil de la station', () => {
    const html = rendre({ ouvert: true, etape: 'jeu', service: true, serie: 0, vies: 1, conseil: 'Visez la date.' })
    expect(html).toContain('lancer la balle')
    expect(html).toContain('Visez la date.')
    expect(html).toContain('1 balle en réserve')
    expect(html).not.toContain('série')
  })

  it('affiche la pause, et l’annonce d’un bonus à la place de l’aide', () => {
    const html = rendre({ ouvert: true, etape: 'jeu', pause: true, message: 'Ancre\u00a0: elle retiendra une balle.' })
    expect(html).toContain('>Pause</p>')
    expect(html).toContain('Reprendre')
    expect(html).toContain('aria-pressed="true"')
    expect(html.split('elle retiendra une balle')).toHaveLength(3)
    expect(html).not.toContain('Flèches ou souris')
  })

  it.each([
    ['silence', true, 'Tout est oublié.'],
    ['silence', false, 'La mémoire a tenu.'],
    ['reconstruction', true, 'Le musée se souvient.'],
  ] as const)('pendant l’étape « %s » (partie gagnée : %s), titre « %s »', (etape, gagne, titre) => {
    expect(rendre({ ouvert: true, etape, pause: false, resultat: { ...resultat, gagne } })).toContain(titre)
  })
})

describe('l’écran de fin', () => {
  it('raconte une partie gagnée : le verdict, le temps, le score, la plus longue série', () => {
    const html = rendre({ ouvert: true, etape: 'fin', resultat })
    expect(html).toContain('Trou de mémoire.')
    expect(html).toContain('page oubliée')
    expect(html).toContain('toute la page en 48')
    expect(html).toContain('12\u202f345')
    expect(html).toContain('<dd>31</dd>')
    // Le record d'avant tient toujours : il s'affiche, sans annonce.
    expect(html).toContain('Record')
    expect(html).toContain('<dd>20 000</dd>')
    expect(html).not.toContain('nouveau record')
    expect(html).toContain('Rejouer')
    expect(html).toContain('Revenir au musée')
    // Le bandeau de jeu laisse la place.
    expect(html).not.toContain('Netteté')
  })

  it('raconte une partie perdue : ce qu’il restait de la page', () => {
    const html = rendre({ ouvert: true, etape: 'fin', resultat: { ...resultat, gagne: false, reste: 0.37, mention: 'La mémoire a tenu.' } })
    expect(html).toContain('La mémoire a tenu.')
    expect(html).toContain('partie terminée')
    expect(html).toContain('Il restait 37')
  })

  it('annonce un record battu', () => {
    const html = rendre({ ouvert: true, etape: 'fin', resultat: { ...resultat, record: 12345, nouveau: true } })
    expect(html).toContain('page oubliée · nouveau record')
  })
})
