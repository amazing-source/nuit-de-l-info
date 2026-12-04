import { afterEach, describe, expect, it, vi } from 'vitest'
import { element, enter, fakeWindow } from './test/salle'

// Ce qu'Obscura observe, ce que les cartes changent, et la porte qui guette : tout ce qui est chargé avec le musée.

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('les capteurs', () => {
  it('comptent un clic tombé à côté d’un bouton, pas un clic réussi ni un clic dans le vide', async () => {
    const { pointerDown, readSignals, page } = await enter()
    const doc = page.document
    page.state.under = element('button')
    pointerDown({ target: element(), clientX: 100, clientY: 100 }, 0, doc)
    expect(readSignals().missedClicks).toBe(1)
    pointerDown({ target: element('button'), clientX: 400, clientY: 100 }, 1000, doc)
    page.state.under = null
    pointerDown({ target: element(), clientX: 700, clientY: 100 }, 2000, doc)
    pointerDown({ target: null, clientX: 900, clientY: 100 }, 3000, doc)
    expect(readSignals().missedClicks).toBe(1)
  })

  it('ne s’observent pas eux-mêmes : rien de ce qui se passe dans la salle des jeux ne compte', async () => {
    const { pointerDown, keyDown, readSignals, page } = await enter()
    page.state.under = element('.cgi', 'button')
    pointerDown({ target: element('.cgi'), clientX: 10, clientY: 10 }, 0, page.document)
    pointerDown({ target: element(), clientX: 10, clientY: 10 }, 5000, page.document)
    keyDown({ target: element('.cgi'), key: 'Tab' })
    expect(readSignals()).toMatchObject({ missedClicks: 0, keyboard: 0 })
  })

  it('reconnaissent un bouton martelé : trois clics au même endroit en moins de 0,8 s', async () => {
    const { pointerDown, readSignals, page } = await enter()
    const at = (x: number, t: number) => pointerDown({ target: element('button'), clientX: x, clientY: 50 }, t, page.document)
    at(50, 0)
    at(52, 300)
    at(500, 400)
    expect(readSignals().rageClicks).toBe(0)
    at(51, 600)
    expect(readSignals().rageClicks).toBe(1)
    // Trois clics espacés : de la patience, pas de l'agacement.
    at(50, 2000)
    at(50, 3000)
    at(50, 4000)
    expect(readSignals().rageClicks).toBe(1)
  })

  it('comptent la touche Tab et les zooms au clavier', async () => {
    const { keyDown, readSignals } = await enter()
    keyDown({ target: element(), key: 'Tab' })
    keyDown({ target: element(), key: 'Tab' })
    keyDown({ target: element(), key: '+', ctrlKey: true })
    keyDown({ target: element(), key: '-', metaKey: true })
    keyDown({ target: element(), key: '+' })
    keyDown({ target: element(), key: 'a', ctrlKey: true })
    expect(readSignals()).toMatchObject({ keyboard: 2, zoom: 2 })
  })

  it('comptent une sélection de texte une fois, par sa longueur seulement', async () => {
    const { selection, readSignals } = await enter()
    selection(4)
    selection(40)
    selection(40)
    selection(0)
    selection(41)
    expect(readSignals().selections).toBe(2)
  })

  it('comptent les souvenirs du futur que le chrono a effacés', async () => {
    const { readSignals, useVisit } = await enter()
    const [first, second] = Object.keys(useVisit.getState().etat)
    useVisit.setState({ etat: { ...useVisit.getState().etat, [first]: 'efface', [second]: 'efface' } })
    expect(readSignals().lost).toBe(2)
  })

  it('se branchent sur la page, lisent les réglages de l’appareil, et se débranchent', async () => {
    const { startSignals, readSignals, onSignals, page } = await enter()
    const { window, clock, viewport, fire, count } = fakeWindow({ media: ['reduced-motion', 'prefers-contrast'] })
    const heard = vi.fn()
    const unlisten = onSignals(heard)
    const stop = startSignals(window, page.document as unknown as Document)
    expect(readSignals()).toMatchObject({ reducedMotion: 1, moreContrast: 1 })

    fire('keydown', { target: element(), key: 'Tab' })
    page.state.under = element('a')
    fire('pointerdown', { target: element(), clientX: 5, clientY: 5 })
    page.state.selection = 'une phrase assez longue pour compter'
    fire('pointerup')
    fire('wheel', { ctrlKey: true })
    fire('wheel', { ctrlKey: false })
    viewport.fire('resize')
    viewport.scale = 1.4
    viewport.fire('resize')
    expect(readSignals()).toMatchObject({ keyboard: 1, missedClicks: 1, selections: 1, zoom: 1 })
    expect(heard).toHaveBeenCalledTimes(5)

    // Dix secondes sans un geste, page visible : une lecture attentive. Page cachée : rien.
    clock.now = 9_000
    clock.ticks[0]()
    expect(readSignals().dwell).toBe(0)
    clock.now = 12_000
    clock.ticks[0]()
    expect(readSignals().dwell).toBe(0.5)
    page.state.visibilityState = 'hidden'
    clock.now = 40_000
    clock.ticks[0]()
    expect(readSignals().dwell).toBe(0.5)

    unlisten()
    stop()
    expect([count('keydown'), count('pointerdown'), count('pointerup'), count('wheel'), viewport.count('resize'), clock.cleared]).toEqual([0, 0, 0, 0, 0, 1])
    fire('keydown', { target: element(), key: 'Tab' })
    expect(readSignals().keyboard).toBe(1)
  })

  it('oublient tout sur demande, sauf les réglages de l’appareil', async () => {
    const { startSignals, bump, forgetSignals, readSignals, page } = await enter()
    const { window } = fakeWindow({ media: ['forced-colors'] })
    Reflect.deleteProperty(window, 'visualViewport')
    startSignals(window, page.document as unknown as Document)()
    bump('keyboard', 9)
    forgetSignals()
    expect(readSignals()).toMatchObject({ keyboard: 0, moreContrast: 1, reducedMotion: 0 })
  })
})

describe('ce que les cartes changent dans le musée', () => {
  it('posent leur attribut sur la page, et l’enlèvent quand la carte quitte le jeu', async () => {
    const { page } = await enter()
    const { applyCards, ATTRIBUTES } = await import('./effects')
    applyCards(['cartel-geant', 'pleine-lumiere', 'fil-d-ariane'])
    expect([...page.attributes].sort()).toEqual(['data-cgi-ariane', 'data-cgi-lumiere', 'data-cgi-texte'])
    applyCards(['pleine-lumiere'])
    expect([...page.attributes]).toEqual(['data-cgi-lumiere'])
    expect(Object.keys(ATTRIBUTES)).toHaveLength(7)
  })

  it('« Visite lente » met le musée en pause, et rend l’état d’avant en partant', async () => {
    const { useQuality } = await enter()
    const { applyCards } = await import('./effects')
    applyCards(['visite-lente'])
    expect(useQuality.getState().paused).toBe(true)
    applyCards(['visite-lente'])
    applyCards([])
    expect(useQuality.getState().paused).toBe(false)
    // Le visiteur avait déjà mis en pause : la carte ne lui retire pas sa pause en partant.
    useQuality.setState({ paused: true })
    applyCards(['visite-lente'])
    applyCards([])
    expect(useQuality.getState().paused).toBe(true)
  })

  it('« Salle calme » passe en mode sobre, « Temps suspendu » arrête le chrono, et tout revient ensuite', async () => {
    const { useQuality, useVisit } = await enter()
    const { applyCards } = await import('./effects')
    expect(useQuality.getState().tier).toBe('high')
    applyCards(['salle-calme', 'temps-suspendu'])
    expect(useQuality.getState().tier).toBe('low')
    expect(useVisit.getState().sansChrono).toBe(true)
    applyCards(['salle-calme', 'temps-suspendu'])
    applyCards([])
    expect(useQuality.getState().tier).toBe('high')
    expect(useVisit.getState().sansChrono).toBe(false)
    // Le chrono était déjà coupé : la carte ne le remet pas en partant, même si on y a touché entre-temps.
    useVisit.getState().toggleSansChrono()
    applyCards(['temps-suspendu'])
    applyCards([])
    expect(useVisit.getState().sansChrono).toBe(true)
    applyCards(['temps-suspendu'])
    useVisit.getState().toggleSansChrono()
    applyCards([])
    expect(useVisit.getState().sansChrono).toBe(true)
  })

  it('« Audioguide » lit ce qui prend le focus et ce qu’on sélectionne, puis se tait', async () => {
    const { page } = await enter()
    const spoken: { text: string; lang: string }[] = []
    const cancel = vi.fn()
    vi.stubGlobal('speechSynthesis', { cancel, speak: (utterance: { text: string; lang: string }) => spoken.push(utterance) })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = ''
        rate = 1
        constructor(public text: string) {}
      },
    )
    const { applyCards } = await import('./effects')
    applyCards(['audioguide'])
    applyCards(['audioguide'])
    expect(spoken).toHaveLength(1)
    expect(spoken[0]).toMatchObject({ lang: 'fr-FR' })
    expect(spoken[0].text).toContain('Audioguide activé')

    page.fire('focusin', { target: { getAttribute: () => 'Ancrer ce souvenir', innerText: 'autre' } })
    page.fire('focusin', { target: { getAttribute: () => null, innerText: '  Le   cartel\n de 2008 ' } })
    page.fire('focusin', { target: null })
    page.state.selection = 'ok'
    page.fire('keyup')
    page.state.selection = 'la réserve mondiale de semences'
    page.fire('pointerup')
    expect(spoken.slice(1).map((utterance) => utterance.text)).toEqual(['Ancrer ce souvenir', 'Le cartel de 2008', 'la réserve mondiale de semences'])

    applyCards([])
    expect([page.count('focusin'), page.count('pointerup'), page.count('keyup')]).toEqual([0, 0, 0])
    expect(cancel).toHaveBeenCalled()
  })

  it('sans synthèse vocale, l’audioguide ne casse rien', async () => {
    await enter()
    const { applyCards, speak } = await import('./effects')
    expect(() => {
      applyCards(['audioguide'])
      speak('personne ne l’entendra')
      applyCards([])
    }).not.toThrow()
  })
})

describe('la porte', () => {
  it('s’ouvre, retient qu’on est entré, et se referme', async () => {
    const { useDoor } = await enter()
    expect(useDoor.getState()).toMatchObject({ open: false, entered: false, sign: false, busy: false })
    useDoor.setState({ sign: true })
    useDoor.getState().enter()
    expect(useDoor.getState()).toMatchObject({ open: true, entered: true, sign: false })
    useDoor.getState().leave()
    expect(useDoor.getState()).toMatchObject({ open: false, entered: true })
  })

  it('sait quand la visite accroche, et quand une adresse demande la salle', async () => {
    const { struggling, wanted, emptySignals } = await enter()
    expect(struggling(emptySignals())).toBe(false)
    expect(struggling({ ...emptySignals(), missedClicks: 2, keyboard: 30 })).toBe(false)
    expect(struggling({ ...emptySignals(), missedClicks: 3 })).toBe(true)
    expect(struggling({ ...emptySignals(), rageClicks: 1 })).toBe(true)
    expect(struggling({ ...emptySignals(), lost: 1 })).toBe(true)
    expect([wanted(''), wanted('?tier=low'), wanted('?salle'), wanted('?ticket=2046-08-N')]).toEqual([false, false, true, true])
  })

  it('à l’ouverture du musée, réapplique les cartes gardées et fait signe une seule fois quand la visite accroche', async () => {
    const { watch, bump, useDoor, useVisit, page } = await enter({ saved: { active: ['fil-d-ariane'] } })
    const { window, clock, count } = fakeWindow()
    const stop = watch(window, page.document as unknown as Document)
    expect([...page.attributes]).toEqual(['data-cgi-ariane'])
    expect(count('keydown')).toBe(1)

    bump('missedClicks', 2)
    expect(useDoor.getState().sign).toBe(false)
    bump('missedClicks')
    expect(useDoor.getState().sign).toBe(true)
    useDoor.setState({ sign: false })
    bump('rageClicks')
    expect(useDoor.getState().sign).toBe(false)

    // L'adresse ne demande pas la salle : on cesse de guetter l'entrée dans le musée.
    clock.ticks[2]()
    expect(useDoor.getState().entered).toBe(false)
    stop()
    expect(count('keydown')).toBe(0)
    expect(clock.cleared).toBe(4)
    expect(useVisit.getState().active).toBe(0)
  })

  it('fait signe quand le chrono efface un souvenir, sauf si la salle est déjà ouverte', async () => {
    const { watch, useDoor, useVisit, page } = await enter()
    const { window, clock } = fakeWindow()
    watch(window, page.document as unknown as Document)
    const [first] = Object.keys(useVisit.getState().etat)
    useVisit.setState({ etat: { ...useVisit.getState().etat, [first]: 'efface' } })
    useDoor.setState({ open: true })
    clock.ticks[1]()
    expect(useDoor.getState().sign).toBe(false)
    useDoor.setState({ open: false })
    clock.ticks[1]()
    expect(useDoor.getState().sign).toBe(true)
  })

  it('ouvre la salle demandée par l’adresse, mais seulement une fois le visiteur entré dans le musée', async () => {
    const { watch, useDoor, page } = await enter()
    const { window, clock } = fakeWindow({ search: '?salle' })
    watch(window, page.document as unknown as Document)
    clock.ticks[2]()
    expect(useDoor.getState().open).toBe(false)
    page.state.main = true
    clock.ticks[2]()
    expect(useDoor.getState()).toMatchObject({ open: true, entered: true })
    clock.ticks[2]()
    expect(clock.cleared).toBe(1)
  })
})
