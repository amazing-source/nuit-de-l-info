import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur, type Machine } from '../../test/navigateur'

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const [trajet, voie] = await Promise.all([import('./trajet'), import('./voie')])
  return { ...trajet, ...voie }
}

afterEach(() => vi.unstubAllGlobals())

// Fait rouler l'embarcation jusqu'à l'arrêt, à 60 images par seconde, et note ce qui s'est passé en route.
function rouler(avancer: (dt: number) => boolean, trajet: { d: number; v: number }) {
  const vu = { images: 0, vitesseMax: 0, min: trajet.d, max: trajet.d }
  while (avancer(1 / 60)) {
    vu.images++
    vu.vitesseMax = Math.max(vu.vitesseMax, Math.abs(trajet.v))
    vu.min = Math.min(vu.min, trajet.d)
    vu.max = Math.max(vu.max, trajet.d)
    if (vu.images > 60 * 120) throw new Error('l’embarcation n’arrive jamais')
  }
  return vu
}

describe('le trajet de l’embarcation', () => {
  it('attend à la première station tant qu’on ne lui demande rien', async () => {
    const { trajet, gallery, avancer, focusAt, DISTANCES } = await charger()
    expect(trajet.d).toBe(DISTANCES[0])
    expect(avancer(1 / 60)).toBe(false)
    expect(gallery.focus).toBe(0)
    expect(focusAt()).toBe(0)
  })

  it('rejoint la station demandée et s’y arrête pile', async () => {
    const { trajet, gallery, allerA, avancer, DISTANCES } = await charger()
    allerA(3)
    const vu = rouler(avancer, trajet)
    expect(vu.images).toBeGreaterThan(30)
    expect(trajet.d).toBe(DISTANCES[3])
    expect(trajet.v).toBe(0)
    expect(gallery.focus).toBeCloseTo(3, 6)
    // Jamais plus loin que la station visée, jamais en arrière au départ.
    expect(vu.max).toBeLessThanOrEqual(DISTANCES[3])
    expect(vu.min).toBeGreaterThanOrEqual(DISTANCES[0])
  })

  it('indique la station courante en continu pendant qu’elle roule', async () => {
    const { gallery, allerA, avancer } = await charger()
    allerA(2)
    for (let i = 0; i < 90; i++) avancer(1 / 60)
    expect(gallery.focus).toBeGreaterThan(0)
    expect(gallery.focus).toBeLessThan(2)
  })

  it('sait revenir en arrière', async () => {
    const { trajet, allerA, avancer, DISTANCES } = await charger()
    allerA(4, true)
    allerA(2)
    const vu = rouler(avancer, trajet)
    expect(trajet.d).toBe(DISTANCES[2])
    expect(vu.min).toBeGreaterThanOrEqual(DISTANCES[2])
    expect(vu.max).toBeLessThanOrEqual(DISTANCES[4])
  })

  it('ramène une demande impossible à la première ou à la dernière station', async () => {
    const { trajet, allerA, DISTANCES } = await charger()
    allerA(99)
    expect(trajet.cible).toBe(DISTANCES.length - 1)
    allerA(-5)
    expect(trajet.cible).toBe(0)
    allerA(2.4)
    expect(trajet.cible).toBe(2)
  })

  it('va plus vite quand la station est loin, sans dépasser son plafond', async () => {
    const { trajet, allerA, avancer } = await charger()
    allerA(1)
    const court = rouler(avancer, trajet)
    allerA(9)
    const long = rouler(avancer, trajet)
    expect(long.vitesseMax).toBeGreaterThan(court.vitesseMax * 2)
    expect(long.vitesseMax).toBeLessThanOrEqual(45)
    // Huit stations ne prennent pas huit fois plus de temps qu'une seule.
    expect(long.images).toBeLessThan(court.images * 4)
  })

  it('change de destination en route', async () => {
    const { trajet, allerA, avancer, DISTANCES } = await charger()
    allerA(6)
    for (let i = 0; i < 120; i++) avancer(1 / 60)
    expect(trajet.d).toBeGreaterThan(DISTANCES[1])
    allerA(1)
    rouler(avancer, trajet)
    expect(trajet.d).toBe(DISTANCES[1])
  })

  it('se pose directement à la station quand on le demande', async () => {
    const { trajet, gallery, allerA, avancer, DISTANCES } = await charger()
    allerA(5, true)
    expect(trajet.d).toBe(DISTANCES[5])
    expect(gallery.focus).toBe(5)
    expect(avancer(1 / 60)).toBe(false)
  })

  it('ne fait pas défiler le décor si la personne a demandé moins d’animations', async () => {
    const { trajet, allerA, avancer, DISTANCES } = await charger({ reducedMotion: true })
    allerA(7)
    expect(trajet.d).toBe(DISTANCES[7])
    expect(avancer(1 / 60)).toBe(false)
  })

  it('prévient la scène à chaque mouvement, et plus du tout une fois arrêtée', async () => {
    const { trajet, allerA, avancer, surMouvement } = await charger()
    const redessiner = vi.fn()
    surMouvement(redessiner)
    allerA(2)
    expect(redessiner).toHaveBeenCalledTimes(1)
    const vu = rouler(avancer, trajet)
    expect(redessiner).toHaveBeenCalledTimes(1 + vu.images)
    avancer(1 / 60)
    expect(redessiner).toHaveBeenCalledTimes(1 + vu.images)
    // Sans scène 3D (WebGL absent), le trajet marche quand même.
    surMouvement(null)
    expect(() => allerA(3)).not.toThrow()
  })
})

describe('partir vers une station demandée', () => {
  it('y envoie l’embarcation, et ne bouge pas quand rien n’est demandé', async () => {
    const { partirVers, trajet } = await charger()
    partirVers(null)
    expect(trajet.cible).toBe(0)
    partirVers(4)
    expect(trajet.cible).toBe(4)
  })
})

describe('le regard pendant le trajet', () => {
  it('se recentre à chaque départ : la pièce de la station reste à l’écran même si la souris ne bouge plus', async () => {
    const { regard, allerA, pas } = await charger()
    // La souris est restée en bas à gauche, là où était le bouton « Partir ».
    Object.assign(regard, { x: -0.8, y: 0.7 })
    allerA(1)
    expect(regard).toEqual({ x: 0, y: 0 })
    // Aux flèches aussi.
    Object.assign(regard, { x: 0.9, y: -0.5 })
    pas(1)
    expect(regard).toEqual({ x: 0, y: 0 })
  })
})

describe('la conduite au clavier', () => {
  const page = { closest: () => null }
  const dansUnChamp = { closest: (selecteur: string) => (selecteur.includes('input') ? {} : null) }
  const rienDOuvert = { querySelector: () => null }
  const unJeuOuvert = { querySelector: (selecteur: string) => (selecteur === 'dialog[open]' ? {} : null) }

  it('avance ou recule d’une station avec les flèches et les touches page, et examine avec E', async () => {
    const { conduite } = await charger()
    for (const key of ['ArrowRight', 'ArrowUp', 'PageDown']) expect(conduite({ key, target: page }, rienDOuvert)).toBe(1)
    for (const key of ['ArrowLeft', 'ArrowDown', 'PageUp']) expect(conduite({ key, target: page }, rienDOuvert)).toBe(-1)
    expect(conduite({ key: 'e', target: page }, rienDOuvert)).toBe('examiner')
    expect(conduite({ key: 'E', target: page }, rienDOuvert)).toBe('examiner')
    expect(conduite({ key: 'a', target: page }, rienDOuvert)).toBe('rien')
    expect(conduite({ key: 'Enter' }, rienDOuvert)).toBe('rien')
  })

  it('ne conduit pas pendant l’intro, avec un raccourci, ni dans un champ', async () => {
    const { conduite } = await charger()
    expect(conduite({ key: 'ArrowRight', target: page }, rienDOuvert, true)).toBe('rien')
    expect(conduite({ key: 'ArrowRight', ctrlKey: true, target: page }, rienDOuvert)).toBe('rien')
    expect(conduite({ key: 'ArrowLeft', altKey: true, target: page }, rienDOuvert)).toBe('rien')
    expect(conduite({ key: 'e', metaKey: true, target: page }, rienDOuvert)).toBe('rien')
    expect(conduite({ key: 'ArrowRight', target: dansUnChamp }, rienDOuvert)).toBe('rien')
  })

  it('ne fait pas avancer le musée derrière un jeu ouvert, même si le focus est retombé sur la page', async () => {
    const { conduite } = await charger()
    expect(conduite({ key: 'ArrowRight', target: page }, unJeuOuvert)).toBe('rien')
    expect(conduite({ key: 'ArrowLeft', target: page }, unJeuOuvert)).toBe('rien')
    expect(conduite({ key: 'e', target: page }, unJeuOuvert)).toBe('rien')
  })
})
