import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur, type Machine } from '../../test/navigateur'

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const [etat, stops, quality] = await Promise.all([import('./state'), import('./data/stops'), import('../../lib/quality')])
  return { ...etat, ...stops, ...quality }
}

afterEach(() => vi.unstubAllGlobals())

// Un faux contexte audio, pour compter les notes du carillon sans rien jouer.
function fauxAudio() {
  const notes: number[] = []
  class Audio {
    currentTime = 0
    destination = {}
    createOscillator() {
      const frequency = { value: 0 }
      return { type: '', frequency, connect: <T>(suite: T) => suite, start: () => notes.push(frequency.value), stop: () => {} }
    }
    createGain() {
      const rampe = () => {}
      return { gain: { setValueAtTime: rampe, linearRampToValueAtTime: rampe, exponentialRampToValueAtTime: rampe }, connect: <T>(suite: T) => suite }
    }
  }
  vi.stubGlobal('AudioContext', Audio)
  return notes
}

describe('l’oubli des souvenirs du futur', () => {
  it('ne commence pas avant l’aile du futur', async () => {
    const { useVisit, SOUVENIRS, PRESENT, SORTIE } = await charger()
    const visit = useVisit.getState()
    visit.tick(30)
    visit.setActive(PRESENT)
    visit.tick(30)
    // Aller droit à la sortie (par le plan) ne lance pas le chrono non plus.
    visit.setActive(SORTIE)
    visit.tick(30)
    expect(useVisit.getState().futurOuvert).toBe(false)
    for (const piece of SOUVENIRS) expect(useVisit.getState().nettete[piece.id]).toBe(1)
  })

  it('efface chaque souvenir à son rythme, les plus lointains moins vite', async () => {
    const { useVisit, SOUVENIRS, PRESENT, DUREES } = await charger()
    useVisit.getState().setActive(PRESENT + 1)
    expect(useVisit.getState().futurOuvert).toBe(true)
    useVisit.getState().tick(10)
    const { nettete } = useVisit.getState()
    SOUVENIRS.forEach((piece, i) => expect(nettete[piece.id]).toBeCloseTo(1 - 10 / DUREES[i], 6))
    expect(nettete[SOUVENIRS[4].id]).toBeGreaterThan(nettete[SOUVENIRS[0].id])
  })

  it('continue de compter quand on revient dans le passé', async () => {
    const { useVisit, SOUVENIRS, PRESENT } = await charger()
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().setActive(1)
    useVisit.getState().tick(10)
    expect(useVisit.getState().nettete[SOUVENIRS[0].id]).toBeLessThan(1)
  })

  it('perd un souvenir arrivé à zéro, et l’annonce', async () => {
    const { useVisit, SOUVENIRS, PRESENT, DUREES } = await charger()
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(DUREES[0])
    const { etat, nettete, message } = useVisit.getState()
    expect(etat[SOUVENIRS[0].id]).toBe('efface')
    expect(nettete[SOUVENIRS[0].id]).toBe(0)
    expect(message).toContain(String(SOUVENIRS[0].year))
    expect(message).toContain(SOUVENIRS[0].title)
    expect(etat[SOUVENIRS[1].id]).toBe('fragile')
  })

  it('garde pour toujours un souvenir ancré', async () => {
    const { useVisit, SOUVENIRS, PRESENT } = await charger()
    const [premier, second] = SOUVENIRS
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(20)
    useVisit.getState().ancrer(premier.id)
    expect(useVisit.getState().etat[premier.id]).toBe('ancre')
    expect(useVisit.getState().nettete[premier.id]).toBe(1)
    expect(useVisit.getState().message).toContain(premier.title)
    useVisit.getState().tick(10_000)
    expect(useVisit.getState().etat[premier.id]).toBe('ancre')
    expect(useVisit.getState().nettete[premier.id]).toBe(1)
    expect(useVisit.getState().etat[second.id]).toBe('efface')
  })

  it('ne rattrape pas un souvenir déjà effacé', async () => {
    const { useVisit, SOUVENIRS, PRESENT, DUREES } = await charger()
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(DUREES[0] + 1)
    useVisit.getState().ancrer(SOUVENIRS[0].id)
    expect(useVisit.getState().etat[SOUVENIRS[0].id]).toBe('efface')
  })

  it('s’arrête en mode sans chrono, puis reprend', async () => {
    const { useVisit, SOUVENIRS, PRESENT } = await charger()
    const id = SOUVENIRS[0].id
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().toggleSansChrono()
    useVisit.getState().tick(30)
    expect(useVisit.getState().nettete[id]).toBe(1)
    useVisit.getState().toggleSansChrono()
    useVisit.getState().tick(30)
    expect(useVisit.getState().nettete[id]).toBeLessThan(1)
  })

  it('ouvre le musée sans chrono avec ?sanschrono : rien ne s’efface, même après dix minutes', async () => {
    const { useVisit, SOUVENIRS, PRESENT } = await charger({ search: '?sanschrono' })
    expect(useVisit.getState().sansChrono).toBe(true)
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(600)
    for (const souvenir of SOUVENIRS) expect(useVisit.getState().nettete[souvenir.id]).toBe(1)
    // Sans l'option, le chrono tourne comme d'habitude.
    const normal = await charger()
    expect(normal.useVisit.getState().sansChrono).toBe(false)
  })

  it('s’arrête quand les animations sont en pause', async () => {
    const { useVisit, useQuality, SOUVENIRS, PRESENT } = await charger()
    useVisit.getState().setActive(PRESENT + 1)
    useQuality.getState().togglePaused()
    useVisit.getState().tick(30)
    expect(useVisit.getState().nettete[SOUVENIRS[0].id]).toBe(1)
  })

  it('accélère avec ?chrono=10, et ignore une valeur qui n’est pas un nombre', async () => {
    const rapide = await charger({ search: '?chrono=10' })
    rapide.useVisit.getState().setActive(rapide.PRESENT + 1)
    rapide.useVisit.getState().tick(1)
    expect(rapide.useVisit.getState().nettete[rapide.SOUVENIRS[0].id]).toBeCloseTo(1 - 10 / rapide.DUREES[0], 6)

    const normal = await charger({ search: '?chrono=vite' })
    normal.useVisit.getState().setActive(normal.PRESENT + 1)
    normal.useVisit.getState().tick(1)
    expect(normal.useVisit.getState().nettete[normal.SOUVENIRS[0].id]).toBeCloseTo(1 - 1 / normal.DUREES[0], 6)
  })
})

describe('le carillon d’un souvenir ancré', () => {
  it('joue trois notes, une seule fois par souvenir', async () => {
    const notes = fauxAudio()
    const { useVisit, SOUVENIRS } = await charger()
    useVisit.getState().ancrer(SOUVENIRS[2].id)
    useVisit.getState().ancrer(SOUVENIRS[2].id)
    expect(notes).toHaveLength(3)
    expect(notes[0]).toBeLessThan(notes[1])
    expect(notes[1]).toBeLessThan(notes[2])
  })

  it('se tait quand le son est coupé', async () => {
    const notes = fauxAudio()
    const { useVisit, SOUVENIRS } = await charger()
    useVisit.getState().toggleSon()
    useVisit.getState().ancrer(SOUVENIRS[2].id)
    expect(notes).toHaveLength(0)
    expect(useVisit.getState().etat[SOUVENIRS[2].id]).toBe('ancre')
  })

  it('n’empêche pas d’ancrer sur une machine sans audio', async () => {
    const { useVisit, SOUVENIRS } = await charger()
    expect(() => useVisit.getState().ancrer(SOUVENIRS[1].id)).not.toThrow()
    expect(useVisit.getState().etat[SOUVENIRS[1].id]).toBe('ancre')
  })
})

describe('la visite', () => {
  it('donne le même billet pour la même requête', async () => {
    const { useVisit } = await charger()
    useVisit.getState().entrer('la fusion')
    const billet = useVisit.getState().billet
    expect(billet).toMatch(/^2046-[0-9A-Z]{5}$/)
    useVisit.getState().entrer('un grille-pain')
    expect(useVisit.getState().billet).not.toBe(billet)
    useVisit.getState().entrer('la fusion')
    expect(useVisit.getState().billet).toBe(billet)
    expect(useVisit.getState().saisie).toBe('la fusion')
  })

  it('donne aussi un billet à qui entre sans rien écrire', async () => {
    const { useVisit } = await charger()
    useVisit.getState().entrer('')
    expect(useVisit.getState().billet).toMatch(/^2046-[0-9A-Z]{5}$/)
  })

  it('ne réveille pas l’interface quand la station ne change pas', async () => {
    const { useVisit } = await charger()
    useVisit.getState().setActive(3)
    const ecoute = vi.fn()
    useVisit.subscribe(ecoute)
    useVisit.getState().setActive(3)
    expect(ecoute).not.toHaveBeenCalled()
    useVisit.getState().setEnRoute(true)
    expect(useVisit.getState().enRoute).toBe(true)
    expect(ecoute).toHaveBeenCalledTimes(1)
  })

  it('coupe le chrono et ferme le plan pendant la visite guidée', async () => {
    const { useVisit } = await charger()
    useVisit.getState().setPlan(true)
    useVisit.getState().setVisite({ voix: true, theme: 'cosmos' })
    useVisit.getState().demarrerVisite()
    expect(useVisit.getState().visite).toEqual({ enCours: true, voix: true, theme: 'cosmos' })
    expect(useVisit.getState().sansChrono).toBe(true)
    expect(useVisit.getState().plan).toBe(false)
    useVisit.getState().arreterVisite()
    expect(useVisit.getState().visite.enCours).toBe(false)
  })

  it('retient la mémoire collective au fil des réponses de la base', async () => {
    const { useVisit } = await charger()
    expect(useVisit.getState().collectif).toEqual({})
    useVisit.getState().setCollectif({ ozone: 12, memoire: 3 })
    useVisit.getState().setCollectif({ ozone: 13 })
    expect(useVisit.getState().collectif).toEqual({ ozone: 13, memoire: 3 })
  })

  it('repart de zéro quand on recommence', async () => {
    const { useVisit, SOUVENIRS, PRESENT, DUREES } = await charger()
    useVisit.getState().entrer('obscura')
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().ancrer(SOUVENIRS[1].id)
    useVisit.getState().tick(DUREES[0])
    useVisit.getState().recommencer()
    const visit = useVisit.getState()
    for (const piece of SOUVENIRS) {
      expect(visit.etat[piece.id]).toBe('fragile')
      expect(visit.nettete[piece.id]).toBe(1)
    }
    expect(visit.futurOuvert).toBe(false)
    expect(visit.billet).toBeNull()
    expect(visit.saisie).toBe('')
    expect(visit.message).toBe('')
  })
})
