import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { fauxNavigateur, type Machine } from '../../test/navigateur'

// La porte du présent : où elle se tient, comment sa lumière monte, et la traversée qui ramène en 2026.

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const [porte, trajet, voie, traversee, sfx, { useVisit }] = await Promise.all([
    import('./porte'),
    import('./trajet'),
    import('./voie'),
    import('./traversee'),
    import('./sfx'),
    import('./state'),
  ])
  return { ...voie, ...trajet, ...porte, ...traversee, sfx, useVisit }
}

beforeEach(() => vi.stubGlobal('cancelAnimationFrame', vi.fn()))
afterEach(() => vi.unstubAllGlobals())

// Fait rouler l'embarcation jusqu'à l'arrêt, à 60 images par seconde. Renvoie la vitesse relevée à chaque image.
function rouler(avancer: (dt: number) => boolean, trajet: { v: number }) {
  const vitesses: number[] = []
  while (avancer(1 / 60) && vitesses.length < 2000) vitesses.push(trajet.v)
  return vitesses
}

describe('la porte du présent', () => {
  it('se tient huit mètres après la dernière station, et la voie continue derrière elle', async () => {
    const { D_SORTIE, D_PORTE, D_AU_DELA, DISTANCES, LONGUEUR } = await charger()
    expect(D_SORTIE).toBe(DISTANCES.at(-1))
    expect(D_PORTE - D_SORTIE).toBe(8)
    // Les rails vont plus loin que l'anneau : on les voit entrer dedans.
    expect(LONGUEUR).toBeGreaterThan(D_PORTE + 1)
    expect(D_AU_DELA).toBeGreaterThan(D_PORTE)
    expect(D_AU_DELA).toBeLessThanOrEqual(LONGUEUR)
  })

  it('n’est qu’une lueur de loin, et brille en plein dans les dernières stations', async () => {
    const { presence, DISTANCES, D_SORTIE } = await charger()
    expect(presence(DISTANCES[0])).toBe(0)
    expect(presence(D_SORTIE)).toBe(1)
    const montee = [0, 8, 14, 18, 21, 23].map((station) => presence(DISTANCES[station]))
    expect(montee.every((valeur, i) => i === 0 || valeur >= montee[i - 1])).toBe(true)
    expect(montee.at(-1)).toBeGreaterThan(montee[0])
  })

  it('n’éblouit que pendant la seconde moitié de la traversée, et blanchit tout au passage de l’anneau', async () => {
    const { traversee, eblouissement, D_SORTIE, D_PORTE, D_AU_DELA } = await charger()
    expect(traversee(D_SORTIE - 30)).toBe(0)
    expect(traversee(D_SORTIE)).toBe(0)
    expect(traversee(D_SORTIE + 4)).toBeCloseTo(0.5, 5)
    expect(traversee(D_PORTE)).toBe(1)
    expect(traversee(D_AU_DELA)).toBe(1)
    expect(eblouissement(D_SORTIE)).toBe(0)
    expect(eblouissement(D_SORTIE + 4)).toBe(0)
    expect(eblouissement(D_SORTIE + 6)).toBeCloseTo(0.5, 5)
    expect(eblouissement(D_PORTE)).toBe(1)
  })

  it('fait redescendre l’année affichée de 2046 à 2026 pendant la traversée', async () => {
    const { anneeDuTrajet, DISTANCES, D_SORTIE, D_PORTE, D_AU_DELA } = await charger()
    const derniere = DISTANCES.length - 1
    // Sur la voie, c'est l'année de la station ; devant la porte, la dernière du musée.
    expect(anneeDuTrajet(0, DISTANCES[0], false)).toBe(2006)
    expect(anneeDuTrajet(derniere, D_SORTIE, false)).toBe(2046)
    // Pendant la traversée, un an tous les quarante centimètres, jusqu'au présent.
    expect(anneeDuTrajet(derniere, D_SORTIE, true)).toBe(2046)
    expect(anneeDuTrajet(derniere, D_SORTIE + 4, true)).toBe(2036)
    expect(anneeDuTrajet(derniere, D_PORTE, true)).toBe(2026)
    expect(anneeDuTrajet(derniere, D_AU_DELA, true)).toBe(2026)
  })

  it('ne fait jamais sauter l’écran blanc : il monte en un quart de seconde, et se dissipe une fois arrivé', async () => {
    const { blancSuivant, auDela, D_SORTIE, D_PORTE, D_AU_DELA } = await charger()
    expect(auDela(D_PORTE)).toBe(false)
    expect(auDela(D_AU_DELA)).toBe(true)
    // À l'arrêt devant la porte : rien.
    expect(blancSuivant(0, D_SORTIE, false, 1 / 60)).toBe(0)
    // Au passage de l'anneau, il vise le blanc complet, mais n'y saute pas.
    expect(blancSuivant(0, D_PORTE, true, 0.1)).toBeCloseTo(0.4, 5)
    expect(blancSuivant(0.9, D_PORTE, true, 0.1)).toBe(1)
    // Arrivé dans le présent, il se dissipe doucement, jusqu'à disparaître.
    expect(blancSuivant(1, D_AU_DELA, true, 0.15)).toBeCloseTo(0.9, 5)
    expect(blancSuivant(0.05, D_AU_DELA, true, 0.15)).toBe(0)
    // Si l'on repart en arrière à travers la porte, on est ébloui de nouveau.
    expect(blancSuivant(0, D_AU_DELA, false, 0.1)).toBeCloseTo(0.4, 5)
  })

  it('est franchie quand l’embarcation s’est arrêtée de l’autre côté, pas avant', async () => {
    const { dansLePresent } = await charger()
    expect(dansLePresent(false, false)).toBe(false)
    expect(dansLePresent(true, true)).toBe(false)
    expect(dansLePresent(true, false)).toBe(true)
  })
})

describe('franchir la porte', () => {
  it('fait repartir l’embarcation de la dernière station, sans freiner, jusque derrière l’anneau', async () => {
    const { allerA, avancer, franchir, trajet, gallery, DISTANCES, D_SORTIE, D_PORTE, D_AU_DELA } = await charger()
    allerA(DISTANCES.length - 1, true)
    expect(trajet.d).toBe(D_SORTIE)
    franchir()
    expect(trajet.franchit).toBe(true)
    // Elle roule : après une demi-seconde, elle n'a pas encore atteint l'anneau.
    for (let i = 0; i < 30; i++) avancer(1 / 60)
    expect(trajet.d).toBeGreaterThan(D_SORTIE)
    expect(trajet.d).toBeLessThan(D_PORTE)
    const vitesses = rouler(avancer, trajet)
    expect(trajet.d).toBe(D_AU_DELA)
    expect(trajet.v).toBe(0)
    // Entre deux et trois secondes en tout : le temps de voir la porte venir.
    expect(vitesses.length + 30).toBeGreaterThan(120)
    expect(vitesses.length + 30).toBeLessThan(180)
    // Elle ne freine jamais : elle va de plus en plus vite jusqu'à l'anneau.
    expect(vitesses.every((vitesse, i) => i === 0 || vitesse > vitesses[i - 1])).toBe(true)
    expect(vitesses.at(-1)).toBeGreaterThan(6)
    // La station reste la sortie : l'interface ne change pas de page pendant la traversée.
    expect(gallery.focus).toBe(DISTANCES.length - 1)
    // Arrivée de l'autre côté, elle ne bouge plus.
    expect(avancer(1 / 60)).toBe(false)
  })

  it('repartir vers une station ramène de ce côté-ci de la porte', async () => {
    const { allerA, avancer, franchir, trajet, DISTANCES } = await charger()
    allerA(DISTANCES.length - 1, true)
    franchir()
    rouler(avancer, trajet)
    allerA(DISTANCES.length - 3)
    expect(trajet.franchit).toBe(false)
    rouler(avancer, trajet)
    expect(trajet.d).toBe(DISTANCES[DISTANCES.length - 3])
  })

  it('pour qui veut moins de mouvement, passe tout de suite de l’autre côté', async () => {
    const { allerA, avancer, franchir, trajet, DISTANCES, D_AU_DELA } = await charger({ reducedMotion: true })
    allerA(DISTANCES.length - 1)
    franchir()
    expect(trajet.d).toBe(D_AU_DELA)
    expect(avancer(1 / 60)).toBe(false)
  })

  it('au clavier : un pas en avant change de station, et, arrêté à la sortie, franchit la porte', async () => {
    const { allerA, avancer, pas, trajet, DISTANCES } = await charger()
    const derniere = DISTANCES.length - 1
    pas(1)
    expect(trajet.cible).toBe(1)
    pas(-1)
    expect(trajet.cible).toBe(0)
    // En route vers la sortie, la flèche ne franchit rien : il faut y être arrêté.
    allerA(derniere - 1, true)
    pas(1)
    expect(trajet.cible).toBe(derniere)
    expect(trajet.franchit).toBe(false)
    pas(1)
    expect(trajet.franchit).toBe(false)
    rouler(avancer, trajet)
    pas(1)
    expect(trajet.franchit).toBe(true)
    // Une fois de l'autre côté, avancer encore ne fait rien ; reculer ramène à la station d'avant.
    rouler(avancer, trajet)
    pas(1)
    expect(trajet.franchit).toBe(true)
    pas(-1)
    expect(trajet.franchit).toBe(false)
    expect(trajet.cible).toBe(derniere - 1)
  })
})

describe('la traversée, côté page', () => {
  it('lance l’embarcation et le son du retour, une seule fois, et seulement si le son est permis', async () => {
    const journal = fauxAudio()
    const { lancerTraversee, trajet, sfx, useVisit, allerA, DISTANCES } = await charger()
    allerA(DISTANCES.length - 1, true)
    // Aucun geste encore : on part, en silence.
    lancerTraversee()
    expect(trajet.franchit).toBe(true)
    expect(journal.sources + journal.notes.length).toBe(0)
    // Avec un geste et le son allumé : le souffle, puis les notes qui redescendent jusqu'à 2026.
    allerA(DISTANCES.length - 1, true)
    sfx.noterGeste()
    lancerTraversee()
    expect(journal.sources).toBe(1)
    const notes = journal.notes.length
    expect(notes).toBeGreaterThan(0)
    lancerTraversee()
    expect(journal.notes.length).toBe(notes)
    // Son coupé : rien.
    allerA(DISTANCES.length - 1, true)
    useVisit.setState({ son: false })
    lancerTraversee()
    expect(journal.notes.length).toBe(notes)
  })

  it('fait blanchir l’écran au rythme de l’embarcation, puis le dissipe une fois dans le présent', async () => {
    const file: ((heure: number) => void)[] = []
    const annule = vi.fn()
    vi.stubGlobal('requestAnimationFrame', (image: (heure: number) => void) => file.push(image))
    vi.stubGlobal('cancelAnimationFrame', annule)
    const { suivreEblouissement, trajet, D_SORTIE, D_PORTE, D_AU_DELA } = await charger()
    const voile = { style: { opacity: '' } }
    let present: typeof voile | null = null
    let heure = 1000
    // Une image tous les dixièmes de seconde.
    const image = () => file.shift()!((heure += 100))
    const arreter = suivreEblouissement(() => present)
    // Tant que l'écran n'est pas dans la page, rien ne casse ; à l'arrêt devant la porte, il n'y touche pas.
    image()
    present = voile
    trajet.d = D_SORTIE
    image()
    expect(voile.style.opacity).toBe('')
    // La traversée : il suit l'éblouissement, sans monter de plus de 0,4 par dixième de seconde.
    trajet.franchit = true
    trajet.d = D_SORTIE + 6
    image()
    expect(voile.style.opacity).toBe('0.400')
    image()
    expect(voile.style.opacity).toBe('0.500')
    trajet.d = D_PORTE
    image()
    image()
    expect(voile.style.opacity).toBe('1.000')
    // Arrivé de l'autre côté, il se dissipe en une seconde et demie.
    trajet.d = D_AU_DELA
    image()
    expect(Number(voile.style.opacity)).toBeCloseTo(1 - 0.1 / 1.5, 2)
    for (let i = 0; i < 20; i++) image()
    expect(voile.style.opacity).toBe('0.000')
    arreter()
    expect(annule).toHaveBeenCalledTimes(1)
    trajet.franchit = false
  })
})

describe('la visite et la porte', () => {
  it('retient qu’on est dans le présent, et l’oublie quand on recommence', async () => {
    const { useVisit } = await charger()
    expect(useVisit.getState().franchi).toBe(false)
    useVisit.getState().setFranchi(true)
    expect(useVisit.getState().franchi).toBe(true)
    useVisit.getState().recommencer()
    expect(useVisit.getState().franchi).toBe(false)
  })
})
