import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { click, enter, fakeWindow, find, read, sequence, spyOnElements } from './test/salle'

// La table en 3D (three.js) a ses propres tests : ici, la salle se rend sans elle.
vi.mock('./scene/Casino', () => ({ default: () => null }))

// Ce que la salle des jeux affiche, et ce que font ses boutons. La page est rendue en HTML, comme le ferait
// un serveur : tout son contenu doit s'y trouver, lisible sans animation et sans souris.

async function open(machine: Parameters<typeof enter>[0] = {}) {
  const room = await enter(machine)
  const elements = spyOnElements()
  const stores = [room.useVisit, room.useQuality, room.useDoor, room.useGame, room.useWheel, room.useDesk, room.useDrawer]
  const render = (node: ReactNode) => {
    elements.length = 0
    // Un rendu serveur lit l'état de départ des magasins : on y recopie l'état du moment.
    for (const store of stores) Object.assign(store.getInitialState(), store.getState())
    // Les espaces insécables de la typographie française sont rendues en espaces simples, pour comparer du texte lisible.
    return renderToStaticMarkup(node).replace(/\u00a0/g, ' ')
  }
  return { ...room, elements, render }
}

const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.doUnmock('react/jsx-dev-runtime')
  vi.doUnmock('react/jsx-runtime')
})

describe('la porte, dans le musée', () => {
  it('n’apparaît qu’une fois le visiteur parti de l’entrée, et ouvre la salle', async () => {
    const { render, elements, useVisit, useDoor } = await open()
    const { default: Door } = await import('./Door')
    expect(render(<Door />)).not.toContain('cgi-porte')
    useVisit.setState({ active: 3 })
    const html = render(<Door />)
    expect(html).toContain('<button type="button" class="cgi-porte"')
    expect(read(html)).toContain('Salle des jeux')
    expect(read(html)).not.toContain('Obscura a une carte pour vous')
    click(elements, 'Salle des jeux')
    expect(useDoor.getState()).toMatchObject({ open: true, entered: true })
    // La salle est un fichier à part : tant qu'il n'est pas arrivé, la porte reste seule.
    expect(render(<Door />)).not.toContain('<dialog')
  })

  it('fait signe quand Obscura a remarqué quelque chose, et s’efface pendant la roulette de l’empathie', async () => {
    const { render, useDoor, useQuality } = await open()
    const { default: Door } = await import('./Door')
    useDoor.setState({ sign: true })
    const html = render(<Door />)
    expect(html).toContain('data-signe="true"')
    expect(read(html)).toContain('Obscura a une carte pour vous')
    expect(html).toMatch(/<p aria-live="polite" class="sr-only">Obscura a remarqué quelque chose/)
    // La pause du musée arrête aussi la lumière qui bat derrière la porte.
    useQuality.setState({ paused: true })
    expect(render(<Door />)).toContain('data-calme="true"')
    useDoor.setState({ busy: true })
    expect(render(<Door />)).not.toContain('cgi-porte')
  })

  it('a son lien dans le plan du musée, qui ferme le plan et ouvre la salle', async () => {
    const { render, elements, useVisit, useDoor } = await open()
    const { default: Plan } = await import('../musee/ui/Plan')
    useVisit.getState().setPlan(true)
    const html = render(<Plan />)
    expect(read(html)).toContain('Salle des jeux : adapter le musée à votre façon de visiter')
    const event = click(elements, 'Salle des jeux', 'a')
    expect(event.preventDefault).toHaveBeenCalled()
    expect(useVisit.getState().plan).toBe(false)
    expect(useDoor.getState().open).toBe(true)
  })
})

describe('la salle', () => {
  it('est une boîte de dialogue titrée, avec un lien d’évitement, ses cinq parties et de quoi sortir', async () => {
    const { render, elements, useDoor, useGame, useVisit, page } = await open()
    const { default: Room } = await import('./Room')
    useDoor.getState().enter()
    useVisit.getState().entrer('la recette de la raclette')
    useGame.getState().deal(sequence(0.2))
    const html = render(<Room />)
    const text = read(html)
    expect(html).toMatch(/<dialog class="cgi-salle" tabindex="-1" aria-labelledby="cgi-titre"/)
    expect(html).toMatch(/<h1 id="cgi-titre">La Maison s’adapte toujours\.<\/h1>/)
    expect(html).toMatch(/<a class="cgi-evitement" href="#cgi-donne">Aller directement à la donne<\/a>/)
    for (const id of ['cgi-donne', 'cgi-jeu', 'cgi-roulette', 'cgi-table', 'cgi-caisse']) {
      expect(html).toContain(`<section id="${id}" aria-labelledby="${id}-titre"`)
      expect(html).toContain(`<h2 id="${id}-titre" tabindex="-1">`)
      expect(html).toContain(`<a href="#${id}">`)
    }
    expect(text).toContain('20 jetons')
    expect(text).toContain('Avantage de la Maison : 0 %')
    expect(text).toContain('requête incomprise : « la recette de la raclette ». alors j’ai regardé comment vous visitez.')
    expect(text).toContain('Aucun argent réel, aucune mise perdue.')
    // Un seul titre de premier niveau, et aucune image sans texte : tout ce qui est décoratif est caché aux lecteurs d'écran.
    expect(count(html, /<h1/g)).toBe(1)
    expect(count(html, /<svg(?! aria-hidden="true")/g)).toBe(0)

    // Un lien d'accès rapide mène à sa partie et y porte le focus.
    const event = click(elements, 'La caisse', 'a')
    expect(event.preventDefault).toHaveBeenCalled()
    expect(page.state.focused).toEqual(['cgi-caisse h2'])
    click(elements, 'Aller directement à la donne', 'a')
    expect(page.state.focused).toEqual(['cgi-caisse h2', 'cgi-donne h2'])

    click(elements, 'Quitter la salle et retourner au musée')
    expect(useDoor.getState().open).toBe(false)
    useDoor.getState().enter()
    ;(find(elements, 'dialog').onClose as () => void)()
    expect(useDoor.getState().open).toBe(false)
  })

  it('ne joue plus d’animation quand le musée est en pause, et fête un jackpot', async () => {
    const { render, useQuality, useGame, useVisit } = await open()
    const { default: Room } = await import('./Room')
    expect(render(<Room />)).not.toContain('data-calme')
    expect(read(render(<Room />))).toContain('obscura › requête incomprise. alors')
    useQuality.setState({ paused: true })
    useGame.setState({ jackpot: true })
    useVisit.setState({ saisie: '' })
    const html = render(<Room />)
    expect(html).toContain('data-calme="true"')
    expect(html).toContain('data-jackpot="true"')
  })
})

describe('les tiroirs et la table en 3D', () => {
  it('Cartes sur table et La caisse s’ouvrent en tiroir, prennent le focus, et se referment par Échap ou par leur bouton', async () => {
    const { render, elements, useDoor, useDrawer, escape, cancel, sync, page } = await open()
    const { default: Room } = await import('./Room')
    useDoor.getState().enter()
    let html = render(<Room />)
    // Fermés, les tiroirs sont hors de portée du clavier et des lecteurs d'écran.
    expect(html).toContain('<section id="cgi-table" aria-labelledby="cgi-table-titre" class="cgi-bande cgi-tiroir" inert="">')
    expect(html).toContain('<section id="cgi-caisse" aria-labelledby="cgi-caisse-titre" class="cgi-bande cgi-tiroir" inert="">')
    expect(html).not.toContain('data-tiroir')

    click(elements, 'Cartes sur table', 'a')
    expect(useDrawer.getState().open).toBe('cgi-table')
    expect(page.state.focused).toEqual(['cgi-table h2'])
    html = render(<Room />)
    expect(html).toContain('data-tiroir="cgi-table"')
    expect(html).toContain('<section id="cgi-table" aria-labelledby="cgi-table-titre" class="cgi-bande cgi-tiroir" data-ouvert="true">')
    expect(html).toContain('<a href="#cgi-table" aria-current="true">')
    expect(html).toContain('<section id="cgi-caisse" aria-labelledby="cgi-caisse-titre" class="cgi-bande cgi-tiroir" inert="">')

    // Échap referme le tiroir, pas la salle, et rend le focus au lien qui l'avait ouvert.
    const key = { key: 'Escape', preventDefault: vi.fn() }
    escape({ key: 'Enter', preventDefault: key.preventDefault })
    expect(useDrawer.getState().open).toBe('cgi-table')
    escape(key)
    expect(key.preventDefault).toHaveBeenCalledTimes(1)
    expect(useDrawer.getState().open).toBeNull()
    expect(page.state.focused.at(-1)).toBe('.cgi-nav a[href="#cgi-table"]')
    // Sans tiroir, Échap ferme la salle comme toute boîte de dialogue.
    const plain = { key: 'Escape', preventDefault: vi.fn() }
    escape(plain)
    cancel(plain)
    expect(plain.preventDefault).not.toHaveBeenCalled()

    // La caisse se referme par son bouton ; la fermeture native de la boîte (cancel) referme d'abord le tiroir.
    click(elements, 'La caisse', 'a')
    expect(page.state.focused.at(-1)).toBe('cgi-caisse h2')
    render(<Room />)
    click(elements, 'Fermer')
    expect(useDrawer.getState().open).toBeNull()
    click(elements, 'La caisse', 'a')
    const native = { preventDefault: vi.fn() }
    cancel(native)
    expect(native.preventDefault).toHaveBeenCalled()
    expect(useDrawer.getState().open).toBeNull()
    // Aller à une autre partie referme le tiroir ouvert ; quitter la salle aussi.
    click(elements, 'Cartes sur table', 'a')
    click(elements, 'Votre jeu', 'a')
    expect(useDrawer.getState().open).toBeNull()
    click(elements, 'La caisse', 'a')
    sync({ open: true, close: vi.fn(), showModal: vi.fn(), focus: vi.fn(), querySelector: () => null }, false, { querySelector: () => null })
    expect(useDrawer.getState().open).toBeNull()
  })

  it('ne charge la table en 3D qu’aux niveaux de qualité moyen et haut, et seulement salle ouverte', async () => {
    const { render, useDoor, useQuality } = await open()
    const { default: Room } = await import('./Room')
    expect(render(<Room />)).not.toContain('data-scene')
    useDoor.getState().enter()
    expect(render(<Room />)).toContain('data-scene="true"')
    useQuality.setState({ tier: 'low' })
    expect(render(<Room />)).not.toContain('data-scene')
  })
})

describe('la donne', () => {
  it('pose trois cartes face visible, chacune avec son nom, son effet, sa cote et ses boutons nommés', async () => {
    const { render, useGame, bump } = await open()
    const { Table } = await import('./Table')
    const { cardById } = await import('./cards')
    bump('keyboard', 12)
    bump('missedClicks', 4)
    useGame.getState().deal(sequence(0.3, 0.7))
    const html = render(<Table />)
    const text = read(html)
    expect(html).toMatch(/<p role="status" class="cgi-obscura-ligne">/)
    expect(text).toContain('une de ces cartes est un bluff')
    expect(text).toContain('Aucune mise · toutes les cartes sont offertes · la Maison s’adapte toujours')
    for (const dealt of useGame.getState().hand) {
      const card = cardById(dealt.id)
      expect(text).toContain(card.name)
      expect(html).toContain(`aria-label="Garder la carte ${card.name}"`)
      expect(html).toContain(`aria-label="Se coucher : écarter la carte ${card.name}"`)
      // Accuser Obscura de bluffer est une supposition du visiteur : le bouton ne dit pas qu'elle n'a aucun indice.
      expect(html).toContain(`aria-label="Accuser Obscura de bluffer sur ${card.name}"`)
    }
    expect(html).not.toContain('n’a aucun indice pour')
    expect(count(text, /Bluff \?/g)).toBe(3)
    expect(text).not.toContain('Bluff !')
    expect(count(text, /Cote d’Obscura \d+ %/g)).toBe(3)
    expect(count(text, /Sa raison : face cachée\./g)).toBe(3)
    expect(text).toContain('Tapis : garder les trois')
    expect(text).toContain('Cartes sur table : voir ses raisons')
  })

  it('« Bluff ? » : Obscura abat son jeu, chaque carte montre sa raison, le bluff est écrit en toutes lettres', async () => {
    const { render, elements, useGame, bump } = await open()
    const { Table } = await import('./Table')
    bump('keyboard', 12)
    bump('missedClicks', 4)
    useGame.getState().deal(sequence(0.3, 0.7))
    render(<Table />)
    click(elements, 'Bluff')
    const called = useGame.getState().called!
    const text = read(render(<Table />))
    expect(useGame.getState().shown).toBe(true)
    expect(count(text, /Mon indice :/g)).toBe(2)
    expect(text).toContain('Bluff Aucun indice : c’était mon bluff.')
    expect(text).toContain(called.right ? 'Vous l’aviez vu.' : 'Vous l’aviez désignée à tort.')
    expect(text).not.toContain('Bluff ?')
    expect(text).not.toContain('Cartes sur table : voir ses raisons')
  })

  it('garder, se coucher, faire tapis, demander une nouvelle donne', async () => {
    const { render, elements, useGame } = await open()
    const { Table } = await import('./Table')
    useGame.getState().deal(sequence(0.5))
    const [first, second, third] = useGame.getState().hand.map((dealt) => dealt.id)
    render(<Table />)
    click(elements, 'Garder')
    expect(useGame.getState().active).toEqual([third])
    click(elements, 'Cartes sur table')
    expect(useGame.getState().shown).toBe(true)
    render(<Table />)
    click(elements, 'Se coucher')
    expect(useGame.getState().hand.map((dealt) => dealt.id)).toEqual([first])
    useGame.setState({ hand: [{ id: first, reason: null, p: 0.2, bluff: false }, { id: second, reason: null, p: 0.2, bluff: false }], shown: false })
    expect(read(render(<Table />))).toContain('Tapis : garder les deux')
    click(elements, 'Tapis')
    expect(useGame.getState().active).toEqual([third, first, second])
    const text = read(render(<Table />))
    expect(text).toContain('La table est vide.')
    expect(text).not.toContain('Tapis : garder')
    click(elements, 'Nouvelle donne')
    expect(useGame.getState().hand).toHaveLength(3)
  })
})

describe('votre jeu', () => {
  it('dit que le musée est intact quand aucune carte n’est en jeu', async () => {
    const { render } = await open()
    const { Play } = await import('./Table')
    const text = read(render(<Play />))
    expect(text).toContain('Aucune carte en jeu')
    expect(text).not.toContain('Retirer')
  })

  it('montre les cartes gardées, la main de poker, et permet de retirer chacune', async () => {
    const { render, elements, useGame } = await open({ saved: { active: ['cartel-geant', 'lecture-facile'] } })
    const { Play } = await import('./Table')
    const html = render(<Play />)
    const text = read(html)
    expect(text).toContain('2 cartes en jeu : le musée est réglé ainsi')
    expect(text).toContain('Paire Deux cartes de la même famille.')
    expect(text).toContain('Lecture , as de pique')
    expect(html).toContain('aria-label="Retirer la carte Lecture facile"')
    click(elements, 'Retirer')
    expect(useGame.getState().active).toEqual(['cartel-geant'])
    expect(read(render(<Play />))).toContain('Une carte en jeu')
  })
})

describe('la roulette de l’empathie', () => {
  it('dessine une case par pièce du musée, cachée aux lecteurs d’écran, et cite sa source', async () => {
    const { render, POCKETS } = await open()
    const { Wheel, Simulation } = await import('./Wheel')
    const html = render(<Wheel />)
    expect(count(html, /class="cgi-case"/g)).toBe(POCKETS.length)
    expect(count(html, /data-case="zero"/g)).toBe(1)
    expect(html).toMatch(/<svg aria-hidden="true" viewBox="-112 -112 224 224" class="cgi-roue">/)
    expect(html).toMatch(/<a href="https:\/\/www\.who\.int\/[^"]+" target="_blank" rel="noreferrer noopener">Organisation mondiale de la santé, Rapport mondial sur la vision, 2019 \(nouvel onglet\)<\/a>/)
    expect(read(html)).toContain('Lancer la roulette')
    expect(read(html)).not.toContain('La bille')
    expect(render(<Simulation />)).toBe('')
  })

  it('lance la roue, annonce la pièce et le regard, emmène le visiteur, puis pose sa question', async () => {
    vi.useFakeTimers()
    const { render, elements, useWheel, useGame, useDoor, POCKETS, CONDITIONS, SPIN_MS } = await open()
    const { Wheel, Simulation } = await import('./Wheel')
    const { cardById, fullName } = await import('./cards')
    render(<Wheel />)
    click(elements, 'Lancer la roulette')
    expect(useWheel.getState().stage).toBe('spinning')
    let text = read(render(<Wheel />))
    expect(text).toContain('Rien ne va plus…')
    expect(text).not.toContain('Lancer la roulette')

    vi.advanceTimersByTime(SPIN_MS)
    const { pocket, condition } = useWheel.getState()
    const look = CONDITIONS[condition]
    text = read(render(<Wheel />))
    expect(text).toContain(`La bille ${POCKETS[pocket].year}`)
    expect(text).toContain(`Le dé ${look.name}`)
    expect(text).toContain('Relancer la roulette')
    click(elements, 'Y aller')
    expect(useWheel.getState().stage).toBe('living')

    // Pendant les vingt secondes : un voile sur le musée, un bandeau net avec un compte à rebours et un bouton pour arrêter.
    const banner = render(<Simulation />)
    expect(banner).toContain(`<div aria-hidden="true" class="cgi-voile" data-regard="${look.id}"></div>`)
    expect(banner).toMatch(/<p role="timer" aria-live="off" class="cgi-bandeau-temps">20(?:<!-- -->)? s<\/p>/)
    expect(read(banner)).toContain(`${look.name} · ${POCKETS[pocket].year}`)
    expect(banner).toContain('aria-describedby="cgi-bandeau-texte"')
    click(elements, 'Arrêter et revenir à la salle')
    expect(useWheel.getState().stage).toBe('question')
    expect(useDoor.getState().open).toBe(true)

    const html = render(<Wheel />)
    // La salle se rouvre sur cette question : elle peut recevoir le focus.
    expect(html).toContain('<fieldset class="cgi-question" tabindex="-1"><legend>')
    expect(read(html)).toContain('Quelle carte aurait aidé ce visiteur ?')
    for (const id of look.choices) expect(read(html)).toContain(fullName(cardById(id)))
    expect(read(html)).not.toContain('Relancer la roulette')
    click(elements, fullName(cardById(look.answers[0])))
    expect(useWheel.getState()).toMatchObject({ stage: 'answered', answer: look.answers[0] })

    // Le verdict est écrit, pas seulement coloré ; les cartes qui aident peuvent être gardées pour la visite.
    text = read(render(<Wheel />))
    expect(text).toContain(`✓ Bonne réponse : ${cardById(look.answers[0]).name}.`)
    expect(text).toContain(look.why)
    click(elements, `Garder « ${cardById(look.answers[1]).name} » pour ma visite`)
    expect(useGame.getState().active).toEqual([look.answers[1]])
    expect(read(render(<Wheel />))).not.toContain(`Garder « ${cardById(look.answers[1]).name} »`)
  })

  it('dit aussi une mauvaise réponse en toutes lettres', async () => {
    const { render, useWheel, CONDITIONS } = await open()
    const { Wheel } = await import('./Wheel')
    const { cardById } = await import('./cards')
    const wrong = CONDITIONS[2].choices.find((id) => !CONDITIONS[2].answers.includes(id))!
    useWheel.setState({ stage: 'answered', condition: 2, answer: wrong })
    expect(read(render(<Wheel />))).toContain(`✕ Pas cette fois : ${cardById(wrong).name}.`)
  })
})

describe('cartes sur table', () => {
  it('à froid, dit qu’Obscura n’a rien vu, et donne la même cote à toutes les cartes', async () => {
    const { render } = await open()
    const { Odds } = await import('./Desk')
    const text = read(render(<Odds />))
    expect(text).toContain('Rien pour l’instant.')
    expect(count(text, /aucun 0 10 %/g)).toBe(10)
    expect(text).toContain('Chaque carte part de 0,15.')
    expect(text).toContain('Garder une carte lui ajoute 0,6 ; se coucher lui retire 0,6 ; la retirer du jeu, 0,3.')
    expect(text).toContain('température 0,45')
  })

  it('montre chaque geste compté, ce qu’elle a appris et la cote de chaque carte, dans de vrais tableaux', async () => {
    const { render, elements, useGame, bump, startSignals, page } = await open({ saved: { active: ['audioguide'], prefs: { audioguide: 0.6, 'salle-calme': -1.2 } } })
    const { Odds } = await import('./Desk')
    startSignals(fakeWindow({ media: ['reduced-motion'] }).window, page.document as unknown as Document)()
    bump('keyboard', 12)
    bump('missedClicks', 4)
    bump('dwell', 0.5)
    const html = render(<Odds />)
    const text = read(html)
    expect(count(html, /<th scope="col">/g)).toBe(6)
    expect(html).toContain('<caption class="sr-only">Les gestes comptés par Obscura pendant votre visite</caption>')
    expect(text).toContain('Clics à côté d’un bouton 4')
    expect(text).toContain('Appuis sur la touche Tab 12')
    expect(text).toContain('Lectures longues 0,5')
    expect(text).toContain('Appareil réglé sur « moins d’animations » oui')
    expect(text).toContain('Audioguide aucun +0,6 en jeu')
    expect(text).toMatch(/Salle calme [^%]+ −1,2 \d+ %/)
    // La carte la plus probable est en tête.
    expect(text.indexOf('Fil d’Ariane')).toBeLessThan(text.indexOf('Cartel géant'))
    click(elements, 'Tout oublier de moi')
    expect(useGame.getState()).toMatchObject({ active: [], prefs: {} })
  })
})

describe('la caisse', () => {
  it('imprime le ticket : le billet du musée, les cartes, les jetons, leur valeur nulle et le code', async () => {
    const { render, useVisit } = await open({ saved: { active: ['pleine-lumiere'], chips: 35 } })
    const { Cashier } = await import('./Desk')
    let text = read(render(<Cashier />))
    expect(text).toContain('Billet d’entrée non présenté')
    expect(text).toContain('Cartes en jeu Pleine lumière')
    expect(text).toContain('Jetons 35')
    expect(text).toContain('Valeur en euros 0,00 €')
    expect(text).toContain('Code du ticket : 2046-08-N')
    expect(text).toContain('Aucun gain pendant cette visite')
    useVisit.getState().entrer('un poème')
    text = read(render(<Cashier />))
    expect(text).toContain(`Billet d’entrée ${useVisit.getState().billet}`)
  })

  it('a un champ étiqueté ; une erreur est écrite, annoncée et reliée au champ', async () => {
    const { render, elements, useDesk, useGame } = await open()
    const { Cashier } = await import('./Desk')
    let html = render(<Cashier />)
    expect(html).toContain('<label for="cgi-code">Code du ticket</label>')
    expect(html).toMatch(/<input id="cgi-code"[^>]*aria-describedby="cgi-code-aide cgi-code-avis"/)
    expect(html).not.toContain('aria-invalid')
    expect(read(html)).toContain('Cartes en jeu aucune')
    ;(find(elements, 'input').onChange as (e: unknown) => void)({ target: { value: 'jackpot' } })
    expect(useDesk.getState().code).toBe('jackpot')
    const event = { preventDefault: vi.fn() }
    ;(find(elements, 'form').onSubmit as (e: unknown) => void)(event)
    expect(event.preventDefault).toHaveBeenCalled()
    html = render(<Cashier />)
    expect(html).toContain('aria-invalid="true"')
    expect(html).toMatch(/<p id="cgi-code-avis" role="alert" class="cgi-avis" data-erreur="true">Erreur : Ce code n’est pas un ticket valide\./)
    expect(html).toContain('value="jackpot"')

    useDesk.getState().type('2046-08-N')
    ;(find(elements, 'form').onSubmit as (e: unknown) => void)(event)
    html = render(<Cashier />)
    expect(useGame.getState().active).toEqual(['pleine-lumiere'])
    expect(html).toMatch(/<p id="cgi-code-avis" role="alert" class="cgi-avis">Ticket encaissé/)
    expect(html).not.toContain('aria-invalid')
  })

  it('copie le lien du ticket et le dit ; tient le relevé des jetons', async () => {
    const { render, elements, useDesk, useGame } = await open()
    const { Cashier } = await import('./Desk')
    const { encodeTicket } = await import('./ticket')
    const { window } = fakeWindow()
    vi.stubGlobal('window', window)
    useGame.getState().keep('audioguide')
    render(<Cashier />)
    click(elements, 'Copier le lien de ce ticket')
    await vi.waitFor(() => expect(useDesk.getState().copied).not.toBeNull())
    expect(window.navigator.clipboard.writeText).toHaveBeenCalledWith(`https://musee.test/visite?ticket=${encodeTicket(['audioguide'])}`)
    let html = render(<Cashier />)
    expect(html).toMatch(/<p role="status" class="cgi-avis">Lien copié\./)
    expect(read(html)).toContain('+5 Première fois : Audioguide')
    useDesk.setState({ copied: { error: true, text: 'La copie a été refusée.' } })
    html = render(<Cashier />)
    expect(html).toMatch(/<p role="status" class="cgi-avis" data-erreur="true">Erreur : La copie a été refusée\./)
  })
})
