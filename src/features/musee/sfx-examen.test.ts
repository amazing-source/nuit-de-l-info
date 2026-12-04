import { afterEach, describe, expect, it, vi } from 'vitest'

// Les sons de l'examen d'une pièce, de l'arrivée en station et de l'intro.
// Un faux contexte audio note chaque son lancé : sa forme d'onde, sa hauteur de départ, les filtres et les souffles.
type Note = { type: string; frequence: number; glisse: number[] }
type Souffle = { de: number; vers: number[] }

function fauxAudio() {
  const joue = { notes: [] as Note[], souffles: [] as Souffle[], tampons: 0 }
  // Un réglage dont on garde la valeur de départ (posée directement ou au début d'une rampe) et les rampes.
  const reglage = () => {
    const suivi = { depart: 0, rampes: [] as number[] }
    const parametre = {
      get value() {
        return suivi.depart
      },
      set value(valeur: number) {
        suivi.depart = valeur
      },
      setValueAtTime: (valeur: number) => {
        suivi.depart = valeur
      },
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: (valeur: number) => suivi.rampes.push(valeur),
    }
    return { parametre, suivi }
  }
  const brancher = <T>(suite: T) => suite
  class Audio {
    currentTime = 0
    sampleRate = 8000
    destination = {}
    state = 'running'
    resume() {
      return Promise.resolve()
    }
    createOscillator() {
      const { parametre, suivi } = reglage()
      const osc = {
        type: '',
        frequency: parametre,
        connect: brancher,
        start: () => joue.notes.push({ type: osc.type, frequence: suivi.depart, glisse: suivi.rampes }),
        stop: () => {},
      }
      return osc
    }
    createGain() {
      return { gain: reglage().parametre, connect: brancher }
    }
    createBiquadFilter() {
      const { parametre, suivi } = reglage()
      return { type: '', frequency: parametre, suivi, connect: brancher }
    }
    createBuffer(_canaux: number, longueur: number) {
      joue.tampons++
      const donnees = new Float32Array(longueur)
      return { getChannelData: () => donnees }
    }
    createBufferSource() {
      let filtre: { suivi: { depart: number; rampes: number[] } } | null = null
      return {
        buffer: null as unknown,
        connect: (suite: { suivi?: { depart: number; rampes: number[] } }) => {
          if (suite.suivi) filtre = suite as typeof filtre
          return suite
        },
        start: () => {
          if (filtre) joue.souffles.push({ de: filtre.suivi.depart, vers: filtre.suivi.rampes })
        },
        stop: () => {},
      }
    }
  }
  vi.stubGlobal('AudioContext', Audio)
  return joue
}

async function charger() {
  vi.resetModules()
  return import('./sfx')
}

afterEach(() => vi.unstubAllGlobals())

// La note propre à une année, la même formule que dans sfx.ts : 330 Hz en 2006, une octave et demie plus haut en 2046.
const noteDe = (annee: number) => 330 * 2 ** (((annee - 2006) / 40) * 1.5)
// Une note de verre est faite de trois partiels : on lit sa fondamentale.
const fondamentales = (notes: Note[]) => notes.filter((note) => note.type === 'sine').map((note) => note.frequence)

describe('le son de l’examen d’une pièce', () => {
  it('à l’ouverture : un coup sourd qui tombe, la vitrine qui s’ouvre vers l’aigu, puis deux notes de verre à l’année de la pièce', async () => {
    const joue = fauxAudio()
    const { sonExamen } = await charger()
    sonExamen(true, 2006)
    // Le coup sourd part de 120 Hz et descend à 58 Hz.
    expect(joue.notes[0]).toMatchObject({ frequence: 120, glisse: [58] })
    // Deux notes de verre de trois partiels chacune.
    expect(joue.notes).toHaveLength(7)
    const verre = fondamentales(joue.notes.slice(1))
    expect(verre[0]).toBeCloseTo(noteDe(2006) * 2)
    expect(verre[3]).toBeCloseTo(noteDe(2006) * 3)
    // Les partiels ne sont pas des multiples exacts : c'est ce qui fait sonner le verre.
    expect(verre[1] / verre[0]).toBeCloseTo(2.76)
    expect(joue.souffles).toEqual([{ de: 500, vers: [2600] }])
  })

  it('au retour à bord : la même chose à l’envers, sans coup sourd, la vitrine qui se referme vers le grave', async () => {
    const joue = fauxAudio()
    const { sonExamen } = await charger()
    sonExamen(false, 2006)
    expect(joue.notes).toHaveLength(6)
    expect(joue.notes.some((note) => note.frequence === 120)).toBe(false)
    expect(fondamentales(joue.notes)[0]).toBeCloseTo(noteDe(2006) * 3)
    expect(joue.souffles).toEqual([{ de: 2200, vers: [380] }])
  })

  it('sonne plus aigu pour une pièce plus tardive : on entend où l’on est dans le temps', async () => {
    const joue = fauxAudio()
    const { sonExamen } = await charger()
    sonExamen(true, 2006)
    const tot = Math.max(...joue.notes.map((note) => note.frequence))
    joue.notes.length = 0
    sonExamen(true, 2046)
    const tard = Math.max(...joue.notes.map((note) => note.frequence))
    expect(tard).toBeGreaterThan(tot * 2.5)
  })
})

describe('le son de l’arrivée en station', () => {
  it('fait entendre les freins qui relâchent, puis une seule note de verre, celle de la pièce', async () => {
    const joue = fauxAudio()
    const { sonArrivee } = await charger()
    sonArrivee(2030)
    expect(joue.souffles).toEqual([{ de: 1400, vers: [260] }])
    expect(joue.notes).toHaveLength(3)
    expect(joue.notes[0].frequence).toBeCloseTo(noteDe(2030) * 2)
  })
})

describe('la note d’un fait divers', () => {
  it('monte une gamme à chaque fait, puis recommence au début de la gamme', async () => {
    const joue = fauxAudio()
    const { sonFait } = await charger()
    for (let rang = 0; rang < 7; rang++) sonFait(rang, 2010)
    const notes = joue.notes.map((note) => note.frequence)
    expect(joue.notes.every((note) => note.type === 'triangle')).toBe(true)
    expect(notes[0]).toBeCloseTo(noteDe(2010) * 2)
    for (let rang = 1; rang < 6; rang++) expect(notes[rang]).toBeGreaterThan(notes[rang - 1])
    // La sixième note est l'octave de la première ; la septième revient à la première.
    expect(notes[5]).toBeCloseTo(notes[0] * 2)
    expect(notes[6]).toBeCloseTo(notes[0])
    // Chaque note a son petit éclat de souffle, très aigu.
    expect(joue.souffles).toHaveLength(7)
    expect(joue.souffles[0]).toEqual({ de: 3200, vers: [5200] })
  })
})

describe('les sons de l’intro', () => {
  it('fait sonner l’espace plus grave qu’une lettre, et deux lettres différemment', async () => {
    const joue = fauxAudio()
    const { sonTouche } = await charger()
    sonTouche(' ')
    sonTouche('a')
    sonTouche('b')
    const [espace, a, b] = joue.notes
    expect(espace).toMatchObject({ frequence: 120, glisse: [70] })
    expect(a.frequence).toBeGreaterThan(espace.frequence)
    expect(a.frequence).not.toBe(b.frequence)
    expect(joue.souffles[0].de).toBe(1300)
    expect(joue.souffles[1].de).toBeGreaterThan(2400)
  })

  it('envoie la requête avec une touche puis la note de verre de 2026', async () => {
    const joue = fauxAudio()
    const { sonEnvoi } = await charger()
    sonEnvoi()
    expect(joue.souffles).toHaveLength(1)
    expect(fondamentales(joue.notes)[1]).toBeCloseTo(noteDe(2026) * 2)
  })

  it('bipe une ligne de réponse, et fait un tic à la note de chaque année qui défile', async () => {
    const joue = fauxAudio()
    const { sonLigne, sonAnnee } = await charger()
    sonLigne()
    expect(joue.notes[0]).toMatchObject({ type: 'triangle', frequence: 1320 })
    sonAnnee(2006)
    sonAnnee(2046)
    expect(joue.notes[1].frequence).toBeCloseTo(noteDe(2006) * 2)
    expect(joue.notes[2].frequence).toBeCloseTo(noteDe(2046) * 2)
  })

  it('plonge dans l’écran : un souffle qui monte, un grave qui tombe, puis le verre de 2046', async () => {
    const joue = fauxAudio()
    const { sonPlongee } = await charger()
    sonPlongee()
    expect(joue.souffles).toEqual([{ de: 160, vers: [5200] }])
    expect(joue.notes[0]).toMatchObject({ frequence: 95, glisse: [38] })
    expect(joue.notes[1].frequence).toBeCloseTo(noteDe(2046) * 2)
    expect(joue.notes[4].frequence).toBeCloseTo(noteDe(2046) * 3)
  })

  it('ne fabrique qu’une fois la seconde de souffle blanc, quel que soit le nombre de sons', async () => {
    const joue = fauxAudio()
    const sfx = await charger()
    sfx.sonExamen(true, 2010)
    sfx.sonArrivee(2010)
    sfx.sonFait(0, 2010)
    sfx.sonTouche('x')
    sfx.sonPlongee()
    expect(joue.tampons).toBe(1)
  })
})

describe('sans audio', () => {
  it('laisse la visite continuer en silence, sans erreur', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('pas d’audio')
        }
      },
    )
    const sfx = await charger()
    expect(() => {
      sfx.sonExamen(true, 2010)
      sfx.sonExamen(false, 2010)
      sfx.sonArrivee(2010)
      sfx.sonFait(2, 2010)
      sfx.sonTouche('a')
      sfx.sonEnvoi()
      sfx.sonLigne()
      sfx.sonAnnee(2030)
      sfx.sonPlongee()
    }).not.toThrow()
  })
})
