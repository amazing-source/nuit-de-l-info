import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../test/navigateur'

// Examiner une pièce de près : quand le musée le permet, et ce qu'on entend.
// Les sons sont remplacés par des espions : on vérifie qu'ils sont demandés, pas qu'ils jouent.
async function charger() {
  fauxNavigateur()
  const sons = { sonExamen: vi.fn(), chime: vi.fn() }
  vi.doMock('./sfx', () => sons)
  const [{ useVisit }, stops] = await Promise.all([import('./state'), import('./data/stops')])
  const pieceA = (index: number) => {
    const stop = stops.STOPS[index]
    if (stop.kind !== 'piece') throw new Error(`la station ${index} doit être une pièce`)
    return stop.piece
  }
  return { useVisit, sons, pieceA, ...stops }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('./sfx')
})

describe('examiner une pièce', () => {
  it('s’ouvre à l’arrêt devant une pièce, ferme le plan et fait entendre la vitrine qui s’ouvre', async () => {
    const { useVisit, sons, pieceA } = await charger()
    useVisit.getState().setActive(1)
    useVisit.getState().setPlan(true)
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(true)
    expect(useVisit.getState().plan).toBe(false)
    expect(sons.sonExamen).toHaveBeenCalledWith(true, pieceA(1).year)
  })

  it('ne s’ouvre ni à l’entrée, ni en roulant, ni devant un souvenir effacé', async () => {
    const { useVisit, sons, PRESENT, pieceA } = await charger()
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(false)

    useVisit.getState().setActive(1)
    useVisit.getState().setEnRoute(true)
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(false)

    useVisit.getState().setEnRoute(false)
    useVisit.getState().setActive(PRESENT + 1)
    const souvenir = pieceA(PRESENT + 1)
    useVisit.setState({ etat: { ...useVisit.getState().etat, [souvenir.id]: 'efface' } })
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(false)
    expect(sons.sonExamen).not.toHaveBeenCalled()
  })

  it('reste muet quand le son est coupé, mais s’ouvre quand même', async () => {
    const { useVisit, sons } = await charger()
    useVisit.getState().setActive(1)
    useVisit.getState().toggleSon()
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(true)
    useVisit.getState().quitterExamen()
    expect(useVisit.getState().examen).toBe(false)
    expect(sons.sonExamen).not.toHaveBeenCalled()
  })
})

describe('revenir à bord', () => {
  it('referme l’examen avec le son de la vitrine qui se referme, une seule fois', async () => {
    const { useVisit, sons, pieceA } = await charger()
    useVisit.getState().setActive(2)
    useVisit.getState().examiner()
    useVisit.getState().quitterExamen()
    expect(useVisit.getState().examen).toBe(false)
    expect(sons.sonExamen).toHaveBeenLastCalledWith(false, pieceA(2).year)
    // Déjà à bord : rien ne se passe, rien ne sonne.
    useVisit.getState().quitterExamen()
    expect(sons.sonExamen).toHaveBeenCalledTimes(2)
  })

  it('se fait tout seul quand l’embarcation repart ou change de station, mais pas quand elle s’arrête', async () => {
    const { useVisit } = await charger()
    useVisit.getState().setActive(1)
    useVisit.getState().examiner()
    useVisit.getState().setEnRoute(false)
    expect(useVisit.getState().examen).toBe(true)
    useVisit.getState().setEnRoute(true)
    expect(useVisit.getState().examen).toBe(false)

    useVisit.getState().setEnRoute(false)
    useVisit.getState().examiner()
    useVisit.getState().setActive(2)
    expect(useVisit.getState().examen).toBe(false)
  })

  it('se fait tout seul quand le souvenir examiné s’efface sous nos yeux', async () => {
    const { useVisit, PRESENT, pieceA } = await charger()
    const souvenir = pieceA(PRESENT + 1)
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().examiner()
    expect(useVisit.getState().examen).toBe(true)
    // Un peu de temps passe : le souvenir pâlit, on l'examine toujours.
    useVisit.getState().tick(1)
    expect(useVisit.getState().examen).toBe(true)
    // Beaucoup de temps : il s'efface, l'examen se referme.
    useVisit.getState().tick(100000)
    expect(useVisit.getState().etat[souvenir.id]).toBe('efface')
    expect(useVisit.getState().examen).toBe(false)
  })
})
