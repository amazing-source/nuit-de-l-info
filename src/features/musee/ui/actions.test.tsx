import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

// Ce que fait la page quand on agit : entrer, choisir une station, ouvrir le plan, ancrer, recommencer.
// La page est rendue en HTML, comme le ferait un serveur. Pour « cliquer », on garde les éléments que les composants
// ont créés pendant le rendu (leur type et leurs propriétés, dont onClick) et on appelle ce qu'ils déclenchent.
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

const lire = (enfant: unknown): string => {
  if (typeof enfant === 'string' || typeof enfant === 'number') return String(enfant)
  if (Array.isArray(enfant)) return enfant.map(lire).join('')
  if (enfant && typeof enfant === 'object' && 'props' in enfant) return lire((enfant as { props: { children?: unknown } }).props.children)
  return ''
}
const trouver = (elements: Element[], type: string, texte = '') => {
  const trouve = elements.filter((element) => element.type === type && lire(element.props.children).includes(texte)).at(-1)
  if (!trouve) throw new Error(`pas de <${type}> « ${texte} »`)
  return trouve.props
}
const cliquer = (elements: Element[], texte: string, type = 'button') => {
  const evenement = { preventDefault: vi.fn() }
  ;(trouver(elements, type, texte).onClick as (e: unknown) => void)(evenement)
  return evenement
}

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const elements = retenirLesElements()
  const sonRetour = vi.fn()
  vi.doMock('../sfx', () => ({ sonExamen: vi.fn(), sonFait: vi.fn(), chime: vi.fn(), gesteFait: () => true, sonRetour }))
  // La mémoire collective répond toujours la même chose : sept visiteurs ont ancré ce souvenir.
  vi.doMock('../collectif', () => ({ compterAncrage: vi.fn(async () => 7), lireAncrages: vi.fn(async () => null), rang: (total: number) => `${total}e` }))
  const [{ useVisit }, { useQuality }, { trajet }, stops, pieces] = await Promise.all([
    import('../state'),
    import('../../../lib/quality'),
    import('../trajet'),
    import('../data/stops'),
    import('../data/pieces'),
  ])
  const rendre = (noeud: ReactNode) => {
    elements.length = 0
    // Un rendu serveur lit l'état de départ des magasins (getInitialState) : on y recopie l'état du moment.
    Object.assign(useVisit.getInitialState(), useVisit.getState())
    Object.assign(useQuality.getInitialState(), useQuality.getState())
    return renderToStaticMarkup(noeud)
  }
  const souvenirs = stops.SOUVENIRS
  const marquer = (etats: Record<string, 'ancre' | 'efface' | 'fragile'>) => useVisit.setState({ etat: { ...useVisit.getState().etat, ...etats } })
  return { useVisit, useQuality, trajet, rendre, elements, souvenirs, marquer, sonRetour, ...stops, ...pieces }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('react/jsx-dev-runtime')
  vi.doUnmock('react/jsx-runtime')
  vi.doUnmock('../sfx')
  vi.doUnmock('../collectif')
})

const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')

describe('l’entrée', () => {
  // Le navigateur lit les champs du formulaire : ici, une requête toute faite.
  const formulaire = (saisie: string) => {
    vi.stubGlobal(
      'FormData',
      class {
        get(nom: string) {
          return nom === 'saisie' ? saisie : null
        }
      },
    )
    return { preventDefault: vi.fn(), currentTarget: {} }
  }

  it('donne un billet à la requête et, sans animation, emmène tout de suite à la première station', async () => {
    const { rendre, elements, useVisit, trajet } = await charger({ reducedMotion: true })
    const { default: Seuil } = await import('./Seuil')
    rendre(<Seuil />)
    const envoi = formulaire('  un poème sur les chats  ')
    ;(trouver(elements, 'form').onSubmit as (e: unknown) => void)(envoi)
    expect(envoi.preventDefault).toHaveBeenCalled()
    expect(useVisit.getState().saisie).toBe('un poème sur les chats')
    expect(useVisit.getState().billet).toMatch(/^2046-[0-9A-Z]{5}$/)
    expect(trajet.cible).toBe(1)
  })

  it('avec les animations, joue d’abord le voyage dans le temps avant de partir', async () => {
    const { rendre, elements, useVisit, trajet } = await charger()
    const { default: Seuil } = await import('./Seuil')
    rendre(<Seuil />)
    ;(trouver(elements, 'form').onSubmit as (e: unknown) => void)(formulaire('x'.repeat(200)))
    // La requête est coupée à 80 caractères, comme le champ.
    expect(useVisit.getState().saisie).toHaveLength(80)
    expect(trajet.cible).toBe(0)
  })

  it('laisse entrer directement, sans rien écrire', async () => {
    const { rendre, elements, trajet } = await charger()
    const { default: Seuil } = await import('./Seuil')
    rendre(<Seuil />)
    const clic = cliquer(elements, 'entrez directement', 'a')
    expect(clic.preventDefault).toHaveBeenCalled()
    expect(trajet.cible).toBe(1)
  })
})

describe('la frise et la barre', () => {
  it('emmène à la station cliquée sur la frise, et arrête alors la visite guidée', async () => {
    const { rendre, elements, useVisit, trajet, STOPS } = await charger()
    const { default: Frise } = await import('./Frise')
    useVisit.getState().demarrerVisite()
    rendre(<Frise />)
    const station = STOPS[3]
    if (station.kind !== 'piece') throw new Error('pièce attendue')
    ;(elements.filter((element) => element.type === 'button')[3].props.onClick as () => void)()
    expect(trajet.cible).toBe(3)
    expect(useVisit.getState().visite.enCours).toBe(false)
  })

  it('montre l’état de chaque souvenir sur la frise, et le compteur d’années pendant le trajet', async () => {
    const { rendre, useVisit, souvenirs, marquer } = await charger()
    const { default: Frise } = await import('./Frise')
    marquer({ [souvenirs[0].id]: 'ancre', [souvenirs[1].id]: 'efface' })
    useVisit.getState().setEnRoute(true)
    const html = rendre(<Frise />)
    expect(html).toContain('data-etat="ancre"')
    expect(html).toContain('data-etat="efface"')
    expect(html).toMatch(/class="compteur visible"/)
    // Deux stations de la même année : l'année n'est écrite qu'une fois.
    expect(html).toContain('data-doublon=""')
  })

  it('affiche la mémoire des souvenirs du futur une fois l’aile ouverte, et les réglages dans leur autre état', async () => {
    const { rendre, useVisit, useQuality, souvenirs, marquer, PRESENT } = await charger()
    const { default: Barre } = await import('./Barre')
    useVisit.getState().setActive(PRESENT + 1)
    marquer({ [souvenirs[0].id]: 'ancre', [souvenirs[1].id]: 'efface' })
    useVisit.setState({ nettete: { ...useVisit.getState().nettete, [souvenirs[1].id]: 0, [souvenirs[2].id]: 0.5 } })
    useVisit.getState().toggleSon()
    useVisit.getState().demarrerVisite()
    useQuality.getState().togglePaused()
    const html = rendre(<Barre />)
    const lu = texte(html)
    expect(html).toContain(`aria-label="Souvenirs du futur : 1 ancrés sur ${souvenirs.length}, 1 effacés"`)
    expect(lu).toContain(`1/${souvenirs.length}`)
    expect(html).toContain('height:50%')
    expect(html).toContain('height:0%')
    expect(lu).toContain('Arrêter la visite')
    expect(html).toContain('aria-label="Remettre le son"')
    expect(lu).toContain('Muet')
    expect(html).toContain('aria-label="Reprendre les animations et le temps"')
  })

  it('revient à l’entrée par le nom du musée, ouvre le plan et arrête la visite guidée', async () => {
    const { rendre, elements, useVisit, trajet } = await charger()
    const { default: Barre } = await import('./Barre')
    trajet.cible = 4
    useVisit.getState().demarrerVisite()
    rendre(<Barre />)
    const clic = cliquer(elements, 'Souvenirs', 'a')
    expect(clic.preventDefault).toHaveBeenCalled()
    expect(trajet.cible).toBe(0)
    cliquer(elements, 'Plan')
    expect(useVisit.getState().plan).toBe(true)
    cliquer(elements, 'Arrêter la visite')
    expect(useVisit.getState().visite.enCours).toBe(false)
  })
})

describe('le plan', () => {
  it('donne l’état de chaque souvenir, la station où l’on est, et la visite en cours', async () => {
    const { rendre, useVisit, souvenirs, marquer, PRESENT } = await charger({ search: '?tier=low' })
    const { default: Plan } = await import('./Plan')
    useVisit.getState().setActive(PRESENT + 1)
    marquer({ [souvenirs[0].id]: 'ancre', [souvenirs[1].id]: 'efface' })
    useVisit.setState({ nettete: { ...useVisit.getState().nettete, [souvenirs[2].id]: 0.42 } })
    useVisit.getState().demarrerVisite()
    const html = rendre(<Plan />)
    const lu = texte(html)
    expect(lu).toContain('ancré')
    expect(lu).toContain('effacé')
    expect(lu).toContain('42 %')
    expect((html.match(/aria-current="location"/g) ?? []).length).toBe(1)
    expect(lu).toContain('Arrêter la visite guidée')
    // Déjà en mode sobre : pas de lien pour y passer.
    expect(lu).toContain("Qualité d'affichage : sobre")
    expect(lu).not.toContain('Passer en mode sobre')
  })

  it('ferme le plan et emmène à la station choisie', async () => {
    const { rendre, elements, useVisit, trajet, STOPS } = await charger()
    const { default: Plan } = await import('./Plan')
    useVisit.getState().setPlan(true)
    rendre(<Plan />)
    cliquer(elements, 'Sortie : ce que vous rapportez')
    expect(useVisit.getState().plan).toBe(false)
    expect(trajet.cible).toBe(STOPS.length - 1)
  })

  it('règle la visite guidée : le parcours, la voix, le départ', async () => {
    const { rendre, elements, useVisit } = await charger()
    const { default: Plan } = await import('./Plan')
    rendre(<Plan />)
    ;(trouver(elements, 'select').onChange as (e: unknown) => void)({ target: { value: 'cosmos' } })
    expect(useVisit.getState().visite.theme).toBe('cosmos')
    const voix = elements.find((element) => element.type === 'input' && element.props.checked === false && element.props.type === 'checkbox')!
    ;(voix.props.onChange as (e: unknown) => void)({ target: { checked: true } })
    expect(useVisit.getState().visite.voix).toBe(true)
    cliquer(elements, 'Démarrer la visite guidée')
    expect(useVisit.getState().visite.enCours).toBe(true)
  })

  it('se ferme par le bouton ou par la touche Échap, mais pas par un clic dans le panneau', async () => {
    const { rendre, elements, useVisit } = await charger()
    const { default: Plan } = await import('./Plan')
    useVisit.getState().setPlan(true)
    rendre(<Plan />)
    const boite = trouver(elements, 'dialog')
    ;(boite.onClick as (e: unknown) => void)({ target: {} })
    expect(useVisit.getState().plan).toBe(true)
    ;(boite.onClose as () => void)()
    expect(useVisit.getState().plan).toBe(false)
    useVisit.getState().setPlan(true)
    cliquer(elements, 'Fermer')
    expect(useVisit.getState().plan).toBe(false)
  })

  it('coupe le chrono, met en pause et coupe le son depuis ses réglages', async () => {
    const { rendre, elements, useVisit, useQuality } = await charger()
    const { default: Plan } = await import('./Plan')
    rendre(<Plan />)
    const reglage = (nom: string) => {
      const etiquette = elements.findIndex((element) => element.type === 'span' && element.props.children === nom)
      const caseACocher = elements.slice(etiquette).find((element) => element.type === 'input')!
      ;(caseACocher.props.onChange as () => void)()
    }
    reglage("Visiter sans chrono (rien ne s'efface)")
    reglage('Mettre en pause les animations et le temps')
    reglage('Son')
    expect(useVisit.getState().sansChrono).toBe(true)
    expect(useQuality.getState().paused).toBe(true)
    expect(useVisit.getState().son).toBe(false)
  })
})

describe('le cartel', () => {
  const souvenirA = async (machine: Machine = {}) => {
    const outils = await charger(machine)
    const index = outils.PRESENT + 1
    const stop = outils.STOPS[index]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'souvenir') throw new Error('souvenir attendu')
    const { default: Cartel } = await import('./Cartel')
    return { ...outils, index, stop, Cartel }
  }

  it('ancre le souvenir, puis retient combien de visiteurs l’ont fait', async () => {
    const { rendre, elements, useVisit, index, stop, Cartel } = await souvenirA()
    rendre(<Cartel stop={stop} index={index} numero={index} />)
    cliquer(elements, 'Ancrer ce souvenir')
    expect(useVisit.getState().etat[stop.piece.id]).toBe('ancre')
    await vi.waitFor(() => expect(useVisit.getState().collectif[stop.piece.id]).toBe(7))
    const html = rendre(<Cartel stop={stop} index={index} numero={index} />)
    const lu = texte(html)
    expect(lu).toContain('Souvenir ancré')
    expect(lu).toContain("Vous êtes la 7e personne à l'ancrer dans ce musée")
    expect(lu).not.toContain('Ancrer ce souvenir')
  })

  it('ne garde que la date d’un souvenir effacé, sans rien à examiner', async () => {
    const { rendre, marquer, index, stop, Cartel } = await souvenirA()
    marquer({ [stop.piece.id]: 'efface' })
    const html = rendre(<Cartel stop={stop} index={index} numero={index} />)
    const lu = texte(html)
    expect(lu).toContain("Ce souvenir s'est effacé avant d'être transmis")
    expect(lu).toContain(String(stop.piece.year))
    expect(lu).not.toContain('Examiner de près')
    expect(html).not.toContain('role="meter"')
  })

  it('ouvre l’examen, et mène à la station d’avant ou d’après', async () => {
    const { rendre, elements, useVisit, trajet, index, stop, Cartel } = await souvenirA()
    useVisit.getState().setActive(index)
    rendre(<Cartel stop={stop} index={index} numero={index} />)
    cliquer(elements, 'Examiner de près')
    expect(useVisit.getState().examen).toBe(true)
    cliquer(elements, 'Précédent')
    expect(trajet.cible).toBe(index - 1)
    cliquer(elements, 'Suivant')
    expect(trajet.cible).toBe(index + 1)
  })

  it('déplie l’histoire sur un grand écran, et la garde repliée sur un téléphone', async () => {
    const { rendre, index, stop, Cartel } = await souvenirA()
    expect(rendre(<Cartel stop={stop} index={index} numero={index} />)).not.toContain('<details open=""')
    vi.stubGlobal('window', { location: { search: '' }, matchMedia: () => ({ matches: true }) })
    expect(rendre(<Cartel stop={stop} index={index} numero={index} />)).toContain('<details open=""')
  })
})

describe('la sortie', () => {
  it('fait le bilan de ce qu’on rapporte, souvenir par souvenir, avec le billet et la requête', async () => {
    const { rendre, useVisit, souvenirs, marquer } = await charger()
    const { default: Sortie } = await import('./Sortie')
    marquer({ [souvenirs[0].id]: 'ancre', [souvenirs[1].id]: 'ancre', [souvenirs[2].id]: 'efface' })
    useVisit.getState().setCollectif({ [souvenirs[0].id]: 12 })
    useVisit.getState().entrer('bonjour')
    // Devant la porte : le bilan et les jetons, pas encore la feuille de route.
    const devant = rendre(<Sortie />)
    expect(texte(devant)).toContain(`Vous rapportez 2 souvenirs sur ${souvenirs.length}.`)
    expect((devant.match(/data-etat="ancre"/g) ?? []).length).toBe(2)
    expect((devant.match(/data-etat="efface"/g) ?? []).length).toBe(1)
    expect(texte(devant)).not.toContain('Premier pas, déjà réel')
    // La porte franchie : la feuille de route.
    useVisit.getState().setFranchi(true)
    const lu = texte(rendre(<Sortie />))
    expect(lu).toContain(`Vous rapportez 2 souvenirs sur ${souvenirs.length}.`)
    expect(lu).toContain('Premier pas, déjà réel')
    expect(lu).toContain("Ce souvenir s'est effacé.")
    expect(lu).toContain('Ancré 12 fois par les visiteurs du musée')
    expect(lu).toContain(`Billet n° ${useVisit.getState().billet} · requête : « bonjour »`)
  })

  it('félicite qui rapporte tout, et dit un seul souvenir au singulier', async () => {
    const { rendre, souvenirs, marquer } = await charger()
    const { default: Sortie } = await import('./Sortie')
    marquer({ [souvenirs[0].id]: 'ancre' })
    expect(texte(rendre(<Sortie />))).toContain(`Vous rapportez 1 souvenir sur ${souvenirs.length}.`)
    marquer(Object.fromEntries(souvenirs.map((piece) => [piece.id, 'ancre' as const])))
    expect(texte(rendre(<Sortie />))).toContain('Vous rapportez tous les souvenirs. La mémoire est intacte.')
  })

  it('renvoie ancrer un souvenir fragile, imprime la feuille de route, et recommence depuis l’entrée', async () => {
    const { rendre, elements, useVisit, trajet, souvenirs, marquer, stopIndex } = await charger()
    const { default: Sortie } = await import('./Sortie')
    const imprimer = vi.fn()
    vi.stubGlobal('window', { location: { search: '' }, matchMedia: () => ({ matches: false }), print: imprimer })
    marquer({ [souvenirs[0].id]: 'ancre' })
    useVisit.getState().entrer('bonjour')
    useVisit.getState().setFranchi(true)
    rendre(<Sortie />)
    cliquer(elements, "Retourner l'ancrer")
    expect(trajet.cible).toBe(stopIndex(souvenirs[souvenirs.length - 1].id))
    cliquer(elements, 'Imprimer ma feuille de route')
    expect(imprimer).toHaveBeenCalled()
    cliquer(elements, 'Recommencer la visite')
    expect(trajet.cible).toBe(0)
    expect(useVisit.getState().etat[souvenirs[0].id]).toBe('fragile')
    expect(useVisit.getState().billet).toBeNull()
    // Recommencer, c'est aussi revenir de ce côté-ci de la porte.
    expect(useVisit.getState().franchi).toBe(false)
  })

  it('devant la porte : « Franchir la porte » fait repartir l’embarcation, avec le son du retour', async () => {
    const { rendre, elements, trajet, sonRetour, SORTIE } = await charger()
    const { default: Sortie } = await import('./Sortie')
    rendre(<Sortie />)
    expect(trajet.franchit).toBe(false)
    cliquer(elements, 'Franchir la porte')
    expect(trajet.franchit).toBe(true)
    expect(trajet.cible).toBe(SORTIE)
    expect(sonRetour).toHaveBeenCalledTimes(1)
    // Un second clic pendant la traversée ne relance rien.
    cliquer(elements, 'Franchir la porte')
    expect(sonRetour).toHaveBeenCalledTimes(1)
  })

  it('devant la porte : on peut d’abord retourner ancrer le premier souvenir encore fragile', async () => {
    const { rendre, elements, trajet, souvenirs, marquer, stopIndex } = await charger()
    const { default: Sortie } = await import('./Sortie')
    marquer({ [souvenirs[0].id]: 'ancre' })
    rendre(<Sortie />)
    cliquer(elements, "Ancrer d'abord ce qui manque")
    expect(trajet.cible).toBe(stopIndex(souvenirs[1].id))
    // Quand tout est ancré ou effacé, il n'y a plus rien à aller chercher.
    marquer(Object.fromEntries(souvenirs.map((piece) => [piece.id, 'ancre' as const])))
    expect(texte(rendre(<Sortie />))).not.toContain("Ancrer d'abord ce qui manque")
  })
})
