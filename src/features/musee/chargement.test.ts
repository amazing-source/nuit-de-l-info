import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { fauxNavigateur } from '../../test/navigateur'

// Le module lit le réglage « Son » de la visite, qui lit le navigateur : on lui en donne un faux avant de le charger.
type Module = typeof import('./chargement')
let m: Module
beforeEach(async () => {
  fauxNavigateur()
  m = await import('./chargement')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const etat = (avance: Partial<{ code: boolean; charges: number; total: number; fini: boolean }> = {}) => ({
  code: false,
  charges: 0,
  total: 0,
  fini: false,
  ...avance,
})

describe('l’avancement du chargement', () => {
  it('avance doucement avec le temps tant que le code de la scène n’est pas là, sans dépasser 30 %', () => {
    expect(m.avancement(etat(), 0)).toBe(0)
    expect(m.avancement(etat(), 3000)).toBeCloseTo(0.5 * 0.3 * 2, 5)
    expect(m.avancement(etat(), 60000)).toBe(0.3)
  })

  it('compte ensuite les fichiers téléchargés, sans afficher 100 % avant la fin réelle', () => {
    expect(m.avancement(etat({ code: true }), 0)).toBeCloseTo(0.33, 5)
    expect(m.avancement(etat({ code: true, charges: 5, total: 10 }), 0)).toBeCloseTo(0.64, 5)
    expect(m.avancement(etat({ code: true, charges: 10, total: 10 }), 0)).toBeCloseTo(0.95, 5)
    expect(m.avancement(etat({ code: true, charges: 12, total: 10 }), 0)).toBeCloseTo(0.95, 5)
    expect(m.avancement(etat({ code: true, charges: 10, total: 10, fini: true }), 0)).toBe(1)
  })

  it('ne recule jamais quand le code arrive après une longue attente', () => {
    expect(m.avancement(etat({ code: true }), 60000)).toBeGreaterThanOrEqual(m.avancement(etat(), 60000))
  })
})

describe('quand quitter l’écran de chargement', () => {
  it('pas avant un minimum, pour ne pas clignoter, même si tout est déjà là', () => {
    expect(m.pret(etat({ fini: true }), m.DUREE_MIN - 1)).toBe(false)
    expect(m.pret(etat({ fini: true }), m.DUREE_MIN)).toBe(true)
  })

  it('et pas après un maximum, même si un fichier traîne', () => {
    expect(m.pret(etat({ code: true, charges: 3, total: 9 }), m.DUREE_MAX - 1)).toBe(false)
    expect(m.pret(etat({ code: true, charges: 3, total: 9 }), m.DUREE_MAX)).toBe(true)
  })
})

describe('le petit wagon', () => {
  it('roule de 2006 à 2046 avec l’avancement, sans sortir des rails', () => {
    expect(m.anneeDe(0)).toBe(2006)
    expect(m.anneeDe(0.5)).toBe(2026)
    expect(m.anneeDe(1)).toBe(2046)
    expect(m.anneeDe(-1)).toBe(2006)
    expect(m.anneeDe(2)).toBe(2046)
  })

  it('a des blagues à raconter pendant l’attente', () => {
    expect(m.BLAGUES.length).toBeGreaterThanOrEqual(4)
    expect(new Set(m.BLAGUES).size).toBe(m.BLAGUES.length)
  })
})

describe('ce que la scène 3D écrit', () => {
  it('le code arrivé, les fichiers comptés, puis la fin', () => {
    const { codeCharge, progres, terminer } = m.useChargement.getState()
    codeCharge()
    progres(3, 7)
    expect(m.useChargement.getState()).toMatchObject({ code: true, charges: 3, total: 7, fini: false })
    terminer()
    expect(m.useChargement.getState().fini).toBe(true)
  })
})

describe('la barre en blocs', () => {
  it('allume un bloc par année, de 0 à 40, sans jamais déborder', () => {
    expect(m.BLOCS).toBe(40)
    expect(m.blocsAllumes(0)).toBe(0)
    expect(m.blocsAllumes(0.5)).toBe(20)
    expect(m.blocsAllumes(0.999)).toBe(39)
    expect(m.blocsAllumes(1)).toBe(40)
    expect(m.blocsAllumes(-3)).toBe(0)
    expect(m.blocsAllumes(7)).toBe(40)
  })

  it('dit ce qui est en train d’arriver, avec le vrai compte des fichiers', () => {
    expect(m.etape(etat())).toBe('Code de la scène 3D…')
    expect(m.etape(etat({ code: true }))).toBe('Modèles et textures…')
    expect(m.etape(etat({ code: true, charges: 12, total: 27 }))).toBe('Modèles et textures : 12 / 27')
    // Un fichier compté deux fois ne fait pas dépasser le total.
    expect(m.etape(etat({ code: true, charges: 30, total: 27 }))).toBe('Modèles et textures : 27 / 27')
    expect(m.etape(etat({ code: true, charges: 27, total: 27, fini: true }))).toBe('Mise en place de la scène…')
  })
})

// Une horloge et des images que le test fait avancer à la main. Comme dans un navigateur, une image demandée n'est jouée qu'une fois.
function fausseHorloge() {
  const horloge = { t: 0, file: [] as (() => void)[], demandees: 0, annulees: [] as number[] }
  vi.stubGlobal('performance', { now: () => horloge.t })
  vi.stubGlobal('requestAnimationFrame', (image: () => void) => {
    horloge.file.push(image)
    return ++horloge.demandees
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => horloge.annulees.push(id))
  // Fait passer `n` images espacées de `dt` millisecondes.
  const avancer = (n: number, dt = 16) => {
    for (let i = 0; i < n; i++) {
      horloge.t += dt
      horloge.file.shift()?.()
    }
  }
  return { horloge, avancer }
}

describe('l’écran qui suit le chargement, image par image', () => {
  const ecran = () => {
    const vu = { variables: [] as [string, string][], pourcents: [] as number[], pret: 0 }
    const racine = { style: { setProperty: (nom: string, valeur: string) => void vu.variables.push([nom, valeur]) } }
    return { vu, racine }
  }

  it('peint la barre et le pourcentage, qui rattrapent le vrai chargement sans jamais reculer', () => {
    const { avancer } = fausseHorloge()
    const { vu, racine } = ecran()
    m.suivreChargement(() => racine, (p) => vu.pourcents.push(p), () => vu.pret++)
    m.useChargement.getState().codeCharge()
    m.useChargement.getState().progres(5, 10)
    avancer(60)
    expect(vu.variables.every(([nom]) => nom === '--avance')).toBe(true)
    const valeurs = vu.variables.map(([, valeur]) => Number(valeur))
    expect(valeurs.every((valeur, i) => i === 0 || valeur >= valeurs[i - 1])).toBe(true)
    // 5 fichiers sur 10 : 33 % + la moitié de 62 %, approché en douceur.
    expect(valeurs.at(-1)).toBeGreaterThan(0.6)
    expect(valeurs.at(-1)).toBeLessThanOrEqual(0.64)
    expect(vu.pourcents.at(-1)).toBe(Math.round(valeurs.at(-1)! * 100))
    expect(vu.pret).toBe(0)
  })

  it('arrive à 100 % quand tout est chargé et que le minimum est passé, le signale une fois et s’arrête', () => {
    const { horloge, avancer } = fausseHorloge()
    const { vu, racine } = ecran()
    m.suivreChargement(() => racine, (p) => vu.pourcents.push(p), () => vu.pret++)
    m.useChargement.getState().codeCharge()
    m.useChargement.getState().terminer()
    avancer(40)
    // Tout est là, mais l'écran reste au moins DUREE_MIN.
    expect(vu.pret).toBe(0)
    avancer(200)
    expect(vu.pret).toBe(1)
    expect(vu.pourcents.at(-1)).toBe(100)
    expect(vu.variables.at(-1)).toEqual(['--avance', '1.0000'])
    // Une fois prêt, plus aucune image n'est demandée.
    const demandees = horloge.demandees
    avancer(5)
    expect(horloge.demandees).toBe(demandees)
  })

  it('sans animation, saute directement à la valeur ; et sait s’arrêter', () => {
    const { horloge, avancer } = fausseHorloge()
    const { vu, racine } = ecran()
    const arreter = m.suivreChargement(() => racine, (p) => vu.pourcents.push(p), () => vu.pret++, true)
    m.useChargement.getState().codeCharge()
    avancer(1)
    expect(vu.pourcents.at(-1)).toBe(33)
    arreter()
    // Il annule bien la dernière image demandée.
    expect(horloge.annulees).toEqual([horloge.demandees])
  })

  it('ne casse pas si l’écran n’est pas encore dans la page', () => {
    const { avancer } = fausseHorloge()
    const pourcents: number[] = []
    m.suivreChargement(() => null, (p) => pourcents.push(p), () => {})
    expect(() => avancer(3)).not.toThrow()
    expect(pourcents.length).toBe(3)
  })

  it('fait un bip par bloc allumé, puis le carillon de fin, seulement après un geste du visiteur', async () => {
    const journal = fauxAudio()
    const { avancer } = fausseHorloge()
    const { vu, racine } = ecran()
    m.suivreChargement(() => racine, (p) => vu.pourcents.push(p), () => vu.pret++)
    m.useChargement.getState().codeCharge()
    avancer(30)
    // Aucun geste : le navigateur refuserait le son, on ne lui demande rien.
    expect(journal.notes.length).toBe(0)
    const { noterGeste } = await import('./sfx')
    noterGeste()
    m.useChargement.getState().terminer()
    avancer(300)
    expect(vu.pret).toBe(1)
    // Des bips carrés qui montent, puis les quatre notes de fin.
    expect(journal.types.every((type) => type === 'square')).toBe(true)
    expect(journal.notes.length).toBeGreaterThan(8)
    expect(journal.notes.slice(-4)).toEqual([523.25, 659.25, 783.99, 1046.5])
    const bips = journal.notes.slice(0, -4)
    expect(bips.every((note, i) => i === 0 || note >= bips[i - 1])).toBe(true)
  })

  it('ne grésille pas quand la barre bondit : jamais deux bips à moins de 45 ms', async () => {
    const journal = fauxAudio()
    const { avancer } = fausseHorloge()
    const { racine } = ecran()
    const { noterGeste } = await import('./sfx')
    noterGeste()
    m.suivreChargement(() => racine, () => {}, () => {})
    m.useChargement.getState().codeCharge()
    m.useChargement.getState().progres(10, 10)
    // 20 images de 5 ms, soit 100 ms : trois bips au plus.
    avancer(20, 5)
    expect(journal.notes.length).toBeGreaterThan(0)
    expect(journal.notes.length).toBeLessThanOrEqual(3)
  })
})

describe('les messages d’attente', () => {
  it('tournent à intervalle régulier, jusqu’à ce qu’on les arrête', () => {
    vi.useFakeTimers()
    let n = 0
    const arreter = m.tourner(() => n++, 1000)
    vi.advanceTimersByTime(3500)
    expect(n).toBe(3)
    arreter()
    vi.advanceTimersByTime(5000)
    expect(n).toBe(3)
  })
})

describe('la porte « Entrer »', () => {
  it('note le geste, joue le son d’entrée et passe à la suite après le fondu', async () => {
    vi.useFakeTimers()
    const journal = fauxAudio()
    const sfx = await import('./sfx')
    let fini = 0
    expect(sfx.gesteFait()).toBe(false)
    m.franchir(true, () => fini++, 650)
    expect(sfx.gesteFait()).toBe(true)
    // La pièce dans la borne : deux notes carrées, un coup sourd, un souffle.
    expect(journal.types.filter((type) => type === 'square').length).toBe(2)
    expect(journal.sources).toBe(1)
    vi.advanceTimersByTime(649)
    expect(fini).toBe(0)
    vi.advanceTimersByTime(1)
    expect(fini).toBe(1)
  })

  it('« Entrer sans le son » coupe le réglage Son et ne joue rien', async () => {
    vi.useFakeTimers()
    const journal = fauxAudio()
    const { useVisit } = await import('./state')
    expect(useVisit.getState().son).toBe(true)
    m.franchir(false, () => {}, 0)
    expect(useVisit.getState().son).toBe(false)
    expect(journal.notes.length + journal.sources).toBe(0)
    // Et le rallume si l'on entre ensuite avec le son.
    m.franchir(true, () => {}, 0)
    expect(useVisit.getState().son).toBe(true)
  })

  it('n’importe quelle touche fait entrer, sauf celles qui servent à naviguer et sauf sur un bouton', () => {
    const ecoutes: Record<string, (event: unknown) => void> = {}
    const retirees: string[] = []
    vi.stubGlobal('window', {
      addEventListener: (nom: string, ecoute: (event: unknown) => void) => (ecoutes[nom] = ecoute),
      removeEventListener: (nom: string) => retirees.push(nom),
    })
    let entrees = 0
    let empeches = 0
    const touche = (key: string, plus: object = {}) => ecoutes.keydown({ key, target: { tagName: 'BODY' }, preventDefault: () => empeches++, ...plus })
    const arreter = m.ecouterTouche(() => entrees++)
    touche('Tab')
    touche('Shift')
    touche('Escape')
    touche('r', { ctrlKey: true })
    // Sur un bouton, Entrée l'active déjà : on ne double pas.
    touche('Enter', { target: { tagName: 'BUTTON' } })
    expect(entrees).toBe(0)
    touche('Enter')
    touche(' ')
    touche('a')
    expect(entrees).toBe(3)
    expect(empeches).toBe(3)
    arreter()
    expect(retirees).toEqual(['keydown'])
  })
})
