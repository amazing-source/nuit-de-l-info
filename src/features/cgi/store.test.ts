import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { enter, fakeWindow, sequence } from './test/salle'

// La partie : la donne, les choix du visiteur, le bluff, la caisse, la roulette de l'empathie, les sons.

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

// Une visite où Obscura a deux indices : douze appuis sur Tab et quatre clics à côté d'un bouton.
async function withClues(saved?: object) {
  const room = await enter({ saved })
  room.bump('keyboard', 12)
  room.bump('missedClicks', 4)
  return room
}

describe('la donne et les choix', () => {
  it('pose une main, annonce le bluff, et retient en jeu la carte gardée', async () => {
    const { useGame, page, storage } = await withClues()
    useGame.getState().deal(sequence(0))
    const { hand, line } = useGame.getState()
    expect(hand).toHaveLength(3)
    expect(line).toContain('une de ces cartes est un bluff')

    const { cardById } = await import('./cards')
    const { ATTRIBUTES } = await import('./effects')
    const kept = hand.find((dealt) => dealt.reason)!.id
    useGame.getState().keep(kept)
    const game = useGame.getState()
    expect(game.active).toEqual([kept])
    expect(game.hand.map((dealt) => dealt.id)).not.toContain(kept)
    expect(game.prefs[kept]).toBe(0.6)
    expect(game.chips).toBe(25)
    expect(game.ledger[0]).toEqual({ n: 5, why: `Première fois : ${cardById(kept).name}` })
    expect(game.line).toContain(`« ${cardById(kept).name} » est en jeu`)
    // Le musée a changé tout de suite, et la partie est mémorisée dans le navigateur.
    expect([...page.attributes]).toEqual([ATTRIBUTES[kept]])
    expect(JSON.parse(storage.data.get('cgi-maison-v2')!)).toMatchObject({ active: [kept], chips: 25, seen: [kept] })

    // La garder deux fois ne change rien.
    useGame.getState().keep(kept)
    expect(useGame.getState().chips).toBe(25)
  })

  it('se coucher écarte la carte et l’apprend à Obscura', async () => {
    const { useGame } = await withClues()
    useGame.getState().deal(sequence(0))
    const [first] = useGame.getState().hand
    useGame.getState().fold(first.id)
    expect(useGame.getState().hand).toHaveLength(2)
    expect(useGame.getState().prefs[first.id]).toBe(-0.6)
    expect(useGame.getState().line).toContain('Couché')
    expect(useGame.getState().chips).toBe(20)
  })

  it('tapis : toute la main d’un seul geste', async () => {
    const { useGame, page } = await withClues()
    useGame.getState().allIn()
    expect(useGame.getState().active).toEqual([])
    useGame.getState().deal(sequence(0))
    const ids = useGame.getState().hand.map((dealt) => dealt.id)
    useGame.getState().allIn()
    expect(useGame.getState().active).toEqual(ids)
    expect(useGame.getState().hand).toEqual([])
    expect(useGame.getState().line).toContain('Tapis ! Les 3 cartes sont en jeu')
    expect(page.attributes.size).toBeGreaterThan(0)
    // Une main d'une seule carte.
    useGame.setState({ hand: [{ id: 'audioguide', reason: null, p: 0.1, bluff: false }], active: [] })
    useGame.getState().allIn()
    expect(useGame.getState().line).toContain('Tapis ! La carte est en jeu')
  })

  it('retirer une carte du jeu rend le musée tel qu’il était, et Obscura la proposera moins', async () => {
    const { useGame, page } = await enter({ saved: { active: ['cartel-geant'], prefs: { 'cartel-geant': 0.6 }, seen: ['cartel-geant'] } })
    useGame.getState().drop('cartel-geant')
    expect(useGame.getState().active).toEqual([])
    expect(useGame.getState().prefs['cartel-geant']).toBeCloseTo(0.3)
    expect(page.attributes.size).toBe(0)
    expect(useGame.getState().line).toContain('quitte votre jeu')
  })

  it('une main de poker rapporte des jetons une seule fois, et la quinte royale est un jackpot', async () => {
    const { useGame } = await enter()
    useGame.getState().keep('cartel-geant')
    useGame.getState().keep('lecture-facile')
    expect(useGame.getState().line).toContain('Paire : Deux cartes de la même famille. +10 jetons.')
    expect(useGame.getState().chips).toBe(20 + 5 + 5 + 10)
    expect(useGame.getState().jackpot).toBe(false)
    useGame.getState().drop('lecture-facile')
    useGame.getState().keep('lecture-facile')
    expect(useGame.getState().chips).toBe(40)

    for (const id of ['contraste-royal', 'visite-lente', 'grandes-portes', 'audioguide'] as const) useGame.getState().keep(id)
    expect(useGame.getState().line).toContain('Jackpot ! Quinte royale')
    expect(useGame.getState().jackpot).toBe(true)
    expect(useGame.getState().hands).toEqual(['Paire', 'Quinte royale'])
    expect(useGame.getState().ledger).toHaveLength(6)
  })
})

describe('le bluff', () => {
  it('démasqué : dix jetons, et Obscura abat son jeu', async () => {
    const { useGame } = await withClues()
    useGame.getState().deal(sequence(0))
    const bluff = useGame.getState().hand.find((dealt) => dealt.bluff)!
    useGame.getState().call(bluff.id)
    expect(useGame.getState()).toMatchObject({ shown: true, called: { id: bluff.id, right: true }, chips: 30 })
    expect(useGame.getState().line).toContain('était du bluff')
    // Son jeu est abattu : on ne peut plus la démasquer une seconde fois.
    useGame.getState().call(bluff.id)
    expect(useGame.getState().chips).toBe(30)
  })

  it('raté : elle montre l’indice qu’elle avait, et quel était son bluff', async () => {
    const { useGame } = await withClues()
    useGame.getState().deal(sequence(0))
    const real = useGame.getState().hand.find((dealt) => dealt.reason)!
    useGame.getState().call(real.id)
    expect(useGame.getState()).toMatchObject({ shown: true, called: { id: real.id, right: false }, chips: 20 })
    expect(useGame.getState().line).toContain('Raté')
    expect(useGame.getState().line).toContain('Mon bluff, c’était «')
  })

  it('n’existe pas à froid, ni pour une carte qui n’est pas sur la table', async () => {
    const { useGame } = await enter()
    useGame.getState().deal(sequence(0.5))
    const [first] = useGame.getState().hand
    useGame.getState().call(first.id)
    expect(useGame.getState()).toMatchObject({ shown: false, called: null })
    useGame.getState().show()
    expect(useGame.getState()).toMatchObject({ shown: true, line: 'Cartes sur table : voici ma raison pour chaque carte.' })
    const absent = (['audioguide', 'cartel-geant', 'salle-calme', 'visite-lente'] as const).find((id) => !useGame.getState().hand.some((dealt) => dealt.id === id))!
    useGame.setState({ shown: false })
    useGame.getState().call(absent)
    expect(useGame.getState().called).toBeNull()
  })
})

describe('la caisse', () => {
  it('encaisse un ticket : ses cartes remplacent le jeu, sur n’importe quel appareil', async () => {
    const { useGame, page } = await withClues({ active: ['audioguide'] })
    useGame.getState().deal(sequence(0))
    expect(useGame.getState().cash('  2046-08-n ')).toBe('ok')
    expect(useGame.getState().active).toEqual(['pleine-lumiere'])
    expect(useGame.getState().seen).toContain('pleine-lumiere')
    expect([...page.attributes]).toEqual(['data-cgi-lumiere'])
    expect(useGame.getState().line).toContain('Ticket encaissé : une carte de retour en jeu')
    expect(useGame.getState().cash('2046-0B-8')).toBe('ok')
    expect(useGame.getState().line).toContain('3 cartes de retour en jeu')
    expect(useGame.getState().hand.some((dealt) => useGame.getState().active.includes(dealt.id))).toBe(false)
  })

  it('accepte un ticket vide, refuse un faux', async () => {
    const { useGame } = await enter({ saved: { active: ['audioguide'] } })
    expect(useGame.getState().cash('2046-00-3')).toBe('ok')
    expect(useGame.getState().active).toEqual([])
    expect(useGame.getState().line).toContain('il était vide')
    expect(useGame.getState().cash('2046-08-A')).toBe('invalid')
    expect(useGame.getState().cash('')).toBe('invalid')
  })

  it('reconnaît le billet d’entrée du musée : 46 jetons, une seule fois', async () => {
    const { useGame, useVisit } = await enter()
    useVisit.getState().entrer('la recette de la raclette')
    const billet = useVisit.getState().billet!
    expect(useGame.getState().cash(billet.toLowerCase())).toBe('billet')
    expect(useGame.getState().chips).toBe(66)
    expect(useGame.getState().line).toContain('46 jetons')
    expect(useGame.getState().cash(billet)).toBe('invalid')
  })

  it('donne des jetons avec leur raison, et garde les six derniers gains', async () => {
    const { useGame } = await enter()
    for (let i = 1; i <= 8; i++) useGame.getState().award(i, `gain ${i}`)
    expect(useGame.getState().chips).toBe(20 + 36)
    expect(useGame.getState().ledger).toHaveLength(6)
    expect(useGame.getState().ledger[0]).toEqual({ n: 8, why: 'gain 8' })
  })

  it('oublie tout sur demande : cartes, préférences, jetons et gestes observés', async () => {
    const { useGame, readSignals, page } = await withClues({ active: ['fil-d-ariane'], prefs: { audioguide: 1.2 }, chips: 90 })
    expect(useGame.getState().chips).toBe(90)
    useGame.getState().reset()
    expect(useGame.getState()).toMatchObject({ active: [], prefs: {}, chips: 20, hand: [], ledger: [] })
    expect(readSignals()).toMatchObject({ keyboard: 0, missedClicks: 0 })
    expect(page.attributes.size).toBe(0)
    expect(useGame.getState().line).toContain('j’ai tout oublié')
  })
})

describe('l’arrivée dans la salle', () => {
  it('trouve une main sur la table, et encaisse une seule fois le ticket venu de l’adresse', async () => {
    const { useGame } = await enter()
    const { window } = fakeWindow({ search: '?ticket=2046-08-N' })
    useGame.getState().arrive(window)
    // La main est posée, puis le ticket encaissé : une carte du ticket ne reste pas sur la table.
    expect(useGame.getState().hand.length).toBeGreaterThanOrEqual(2)
    expect(useGame.getState().hand.map((dealt) => dealt.id)).not.toContain('pleine-lumiere')
    expect(useGame.getState().active).toEqual(['pleine-lumiere'])
    expect(window.history.replaceState).toHaveBeenCalledTimes(1)
    useGame.getState().drop('pleine-lumiere')
    const hand = useGame.getState().hand
    useGame.getState().arrive(window)
    expect(useGame.getState().active).toEqual([])
    expect(useGame.getState().hand).toBe(hand)
  })

  it('sans ticket dans l’adresse, ne touche à rien d’autre', async () => {
    const { useGame } = await enter({ saved: { active: ['audioguide'] } })
    const { window } = fakeWindow()
    useGame.getState().arrive(window)
    expect(useGame.getState().active).toEqual(['audioguide'])
    expect(window.history.replaceState).not.toHaveBeenCalled()
  })
})

describe('la roulette de l’empathie', () => {
  it('a une case par pièce du musée, et des réponses parmi les choix proposés', async () => {
    const { POCKETS, CONDITIONS, PIPS } = await enter()
    const { STOPS } = await import('../musee/data/stops')
    expect(POCKETS).toHaveLength(STOPS.filter((stop) => stop.kind === 'piece').length)
    expect(POCKETS[0].year).toBe(2007)
    expect(POCKETS.at(-1)!.year).toBe(2046)
    expect(PIPS.map((pips) => pips.length)).toEqual([1, 2, 3, 4])
    for (const condition of CONDITIONS) {
      expect(condition.choices).toHaveLength(4)
      expect(condition.answers.every((answer) => condition.choices.includes(answer))).toBe(true)
    }
  })

  it('dessine ses cases : une couronne, découpée en parts égales', async () => {
    const { wedge, labelOf, angleOf, POCKETS } = await enter()
    expect(wedge(0, 62, 102)).toMatch(/^M0 -102A102 102 0 0 1 [\d.]+ -[\d.]+L[\d.]+ -[\d.]+A62 62 0 0 0 0 -62Z$/)
    const step = 360 / POCKETS.length
    expect(labelOf(0, 82).degrees).toBeCloseTo(step / 2, 1)
    expect(Number(labelOf(0, 82).y)).toBeLessThan(0)
    expect(angleOf(0)).toBeCloseTo(-step / 2)
    expect(angleOf(POCKETS.length)).toBeCloseTo(-360 - step / 2)
  })

  it('tourne, s’arrête sur une pièce, emmène le visiteur vingt secondes, puis pose sa question', async () => {
    vi.useFakeTimers()
    const { useWheel, useGame, useDoor, useQuality, POCKETS, SECONDS, SPIN_MS } = await enter()
    const { trajet } = await import('../musee/trajet')
    useDoor.getState().enter()
    // Avant le lancer, rien d'autre ne répond.
    useWheel.getState().land()
    useWheel.getState().live()
    useWheel.getState().stop()
    useWheel.getState().reply('audioguide')
    useWheel.getState().tick()
    expect(useWheel.getState().stage).toBe('idle')

    useWheel.getState().launch(sequence(0.3, 0.6))
    const pocket = Math.floor(0.3 * POCKETS.length)
    expect(useWheel.getState()).toMatchObject({ stage: 'spinning', pocket, condition: 2, turn: 2 * POCKETS.length + pocket })
    expect(useGame.getState().line).toBe('Rien ne va plus.')
    // Rien ne va plus : un second lancer ne compte pas.
    useWheel.getState().launch(sequence(0.9, 0.9))
    expect(useWheel.getState().pocket).toBe(pocket)

    vi.advanceTimersByTime(SPIN_MS)
    expect(useWheel.getState().stage).toBe('landed')
    expect(useGame.getState().line).toContain(`La bille s’arrête sur ${POCKETS[pocket].year}`)
    expect(useGame.getState().line).toContain('Le dé donne 3 : vision tunnel.')

    useWheel.getState().live()
    expect(useWheel.getState()).toMatchObject({ stage: 'living', left: SECONDS })
    expect(useDoor.getState()).toMatchObject({ open: false, busy: true })
    expect(trajet.cible).toBe(POCKETS[pocket].index)
    vi.advanceTimersByTime(3000)
    expect(useWheel.getState().left).toBe(SECONDS - 3)
    // La pause du musée arrête aussi ce temps-là.
    useQuality.setState({ paused: true })
    vi.advanceTimersByTime(5000)
    expect(useWheel.getState().left).toBe(SECONDS - 3)
    useQuality.setState({ paused: false })
    vi.advanceTimersByTime((SECONDS - 3) * 1000)
    expect(useWheel.getState()).toMatchObject({ stage: 'question', left: 0 })
    expect(useDoor.getState()).toMatchObject({ open: true, busy: false })
    expect(useGame.getState().line).toContain('Quelle carte aurait aidé ce visiteur ?')

    // Agrandir n'aide pas un champ de vision réduit : mauvaise réponse, et l'explication.
    useWheel.getState().reply('cartel-geant')
    expect(useWheel.getState()).toMatchObject({ stage: 'answered', answer: 'cartel-geant' })
    expect(useGame.getState().line).toContain('Pas cette fois : « Audioguide » ou « Temps suspendu » aurait aidé.')
    expect(useGame.getState().chips).toBe(20)
  })

  it('une bonne réponse rapporte quinze jetons ; on peut arrêter avant la fin ; en pause, la bille est déjà arrivée', async () => {
    vi.useFakeTimers()
    const { useWheel, useGame, useQuality, still, POCKETS } = await enter()
    expect(still()).toBe(false)
    useQuality.setState({ paused: true })
    expect(still()).toBe(true)
    useWheel.getState().launch(sequence(0.99, 0))
    vi.advanceTimersByTime(0)
    expect(useWheel.getState()).toMatchObject({ stage: 'landed', pocket: POCKETS.length - 1, condition: 0 })
    useWheel.getState().live()
    useWheel.getState().stop()
    expect(useWheel.getState().stage).toBe('question')
    useWheel.getState().reply('audioguide')
    expect(useGame.getState().chips).toBe(35)
    expect(useGame.getState().line).toContain('Bien vu.')
    expect(useGame.getState().ledger[0].why).toBe('Roulette de l’empathie : vision floue')
    // On relance : la roue repart de la case où elle est, toujours dans le même sens.
    const before = useWheel.getState().turn
    useWheel.getState().launch(sequence(0, 0))
    expect(useWheel.getState().turn).toBe(before + 2 * POCKETS.length + 1)
  })
})

describe('les sons de la salle', () => {
  it('suivent les règles du musée : rien avant un geste, rien si le son est coupé, rien en pause', async () => {
    const journal = fauxAudio()
    const { noterGeste, useVisit, useQuality } = await enter()
    const { play, playWheel, allowed, noteOf } = await import('./sound')
    play('deal')
    playWheel([2007, 2008], 1)
    expect(allowed()).toBe(false)
    expect(journal.notes).toEqual([])
    noterGeste()
    useVisit.setState({ son: false })
    play('deal')
    useVisit.setState({ son: true })
    useQuality.setState({ paused: true })
    play('deal')
    expect(journal.notes).toEqual([])
    useQuality.setState({ paused: false })
    play('deal')
    expect(journal.notes).toEqual([620, 700, 780])
    expect(journal.types.every((type) => type === 'sine')).toBe(true)
    // La roulette joue la note de chaque année croisée : la gamme du musée.
    playWheel([2006, 2026, 2046], 2)
    expect(journal.notes.slice(3)).toEqual([noteOf(2006), noteOf(2026), noteOf(2046)])
    expect(noteOf(2006)).toBe(330)
    expect(noteOf(2046)).toBeCloseTo(330 * 2 ** 1.5)
  })

  it('réveillent un contexte audio endormi, et se taisent sans erreur quand il n’y a pas d’audio', async () => {
    const resume = vi.fn(async () => {})
    const { noterGeste } = await enter()
    const { play, playWheel } = await import('./sound')
    noterGeste()
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('pas de carte son')
        }
      },
    )
    expect(() => {
      play('jackpot')
      playWheel([2007], 1)
    }).not.toThrow()
    fauxAudio()
    const Faux = globalThis.AudioContext
    vi.stubGlobal(
      'AudioContext',
      class extends Faux {
        state = 'suspended' as AudioContextState
        resume = resume
      },
    )
    play('keep')
    expect(resume).toHaveBeenCalled()
  })
})

describe('la salle elle-même', () => {
  it('s’ouvre comme une boîte de dialogue, prend le focus, et accueille le visiteur', async () => {
    const { sync, useGame } = await enter()
    const arrive = vi.fn()
    useGame.setState({ arrive })
    const focused: string[] = []
    const dialog = {
      open: false,
      showModal: vi.fn(() => void (dialog.open = true)),
      close: vi.fn(() => void (dialog.open = false)),
      focus: () => void focused.push('la salle'),
      querySelector: (selector: string) => ({ focus: () => void focused.push(selector), scrollIntoView: vi.fn() }),
    }
    sync(null, true)
    sync(dialog, false)
    expect(dialog.close).not.toHaveBeenCalled()
    sync(dialog, true)
    sync(dialog, true)
    expect(dialog.showModal).toHaveBeenCalledTimes(1)
    expect(arrive).toHaveBeenCalledTimes(1)
    expect(focused).toEqual(['la salle'])
    // À la fermeture, le focus va au bouton du bandeau de la roulette s'il est là.
    sync(dialog, false, dialog)
    expect(dialog.close).toHaveBeenCalledTimes(1)
    expect(focused).toEqual(['la salle', '.cgi-bandeau button'])
    dialog.open = true
    sync(dialog, false, { querySelector: () => null })
    expect(dialog.close).toHaveBeenCalledTimes(2)
  })

  it('se rouvre sur la question de la roulette quand le visiteur revient du musée', async () => {
    const { sync, useGame, useWheel } = await enter()
    useGame.setState({ arrive: vi.fn() })
    const done: string[] = []
    const question = {
      focus: (options?: FocusOptions) => void done.push(`focus ${JSON.stringify(options)}`),
      scrollIntoView: (options?: ScrollIntoViewOptions) => void done.push(`vue ${JSON.stringify(options)}`),
    }
    const asked: string[] = []
    const dialog = {
      open: false,
      showModal: () => void (dialog.open = true),
      close: () => void (dialog.open = false),
      focus: () => void done.push('la salle'),
      querySelector: (selector: string) => {
        asked.push(selector)
        return question
      },
    }
    useWheel.setState({ stage: 'question' })
    sync(dialog, true)
    // La question est amenée au milieu de l'écran, puis prend le focus sans faire défiler une seconde fois.
    expect(asked).toEqual(['.cgi-question'])
    expect(done).toEqual(['vue {"block":"center"}', 'focus {"preventScroll":true}'])
    expect(useGame.getState().arrive).toHaveBeenCalledTimes(1)
    // Une question déjà répondue ne retient plus personne : la salle reprend le focus.
    sync(dialog, false, { querySelector: () => null })
    useWheel.setState({ stage: 'answered' })
    sync(dialog, true)
    expect(asked).toEqual(['.cgi-question'])
    expect(done.at(-1)).toBe('la salle')
  })

  it('mène à chacune de ses parties et y porte le focus', async () => {
    const { goTo, jump, SECTIONS, page, useQuality } = await enter()
    expect(SECTIONS.map(([id]) => id)).toEqual(['cgi-donne', 'cgi-jeu', 'cgi-roulette', 'cgi-table', 'cgi-caisse'])
    goTo('cgi-roulette')
    expect(page.state.scrolled).toEqual(['cgi-roulette'])
    expect(page.state.focused).toEqual(['cgi-roulette h2'])
    goTo('absent')
    const event = { preventDefault: vi.fn() }
    useQuality.setState({ paused: true })
    jump('cgi-caisse')(event)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(page.state.focused).toEqual(['cgi-roulette h2', 'cgi-caisse h2'])
  })

  it('tient la caisse : un code faux est expliqué en toutes lettres, un bon code est encaissé', async () => {
    const { useDesk, useGame, useVisit } = await enter()
    useDesk.getState().type('2046-08-A')
    useDesk.getState().submit()
    expect(useDesk.getState().notice).toMatchObject({ error: true })
    expect(useDesk.getState().notice!.text).toContain('Un ticket ressemble à 2046-1F-7')
    expect(useDesk.getState().code).toBe('2046-08-A')
    useDesk.getState().type('2046-08-N')
    expect(useDesk.getState().notice).toBeNull()
    useDesk.getState().submit()
    expect(useDesk.getState()).toMatchObject({ code: '', notice: { error: false, text: 'Ticket encaissé : vos cartes sont en jeu.' } })
    expect(useGame.getState().active).toEqual(['pleine-lumiere'])
    useVisit.getState().entrer('un poème')
    useDesk.getState().type(useVisit.getState().billet!)
    useDesk.getState().submit()
    expect(useDesk.getState().notice!.text).toContain('Billet d’entrée reconnu')
  })

  it('copie le lien du ticket, ou dit quoi faire si le navigateur refuse', async () => {
    const { useDesk } = await enter()
    const { window } = fakeWindow({ search: '?tier=low' })
    await useDesk.getState().copy(['pleine-lumiere'], window)
    expect(window.navigator.clipboard.writeText).toHaveBeenCalledWith('https://musee.test/visite?ticket=2046-08-N')
    expect(useDesk.getState().copied).toMatchObject({ error: false })
    window.navigator.clipboard.writeText.mockRejectedValueOnce(new Error('refusé'))
    await useDesk.getState().copy([], window)
    expect(useDesk.getState().copied).toMatchObject({ error: true })
    expect(useDesk.getState().copied!.text).toContain('Recopiez le code')
  })

  it('écrit les nombres à la française', async () => {
    const { french, signed, percent, share } = await enter()
    expect([french(0.15), french(3), french(0.456)]).toEqual(['0,15', '3', '0,46'])
    expect([signed(0.6), signed(-1.2), signed(0)]).toEqual(['+0,6', '−1,2', '0'])
    expect(percent(0.426)).toBe('43\u00a0%')
    expect(share(0.426)).toBe('43%')
  })
})
