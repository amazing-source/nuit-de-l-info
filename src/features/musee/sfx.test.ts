import { afterEach, describe, expect, it, vi } from 'vitest'

// Un faux contexte audio : il note ce qu'on lui demande de jouer, sans rien jouer.
function fauxAudio() {
  const joue = { contextes: 0, notes: [] as number[], volumes: [] as number[], filtres: [] as number[], boucles: 0, souffles: 0, reveils: 0 }
  const parametre = (cibles?: number[]) => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: (cible: number) => cibles?.push(cible),
  })
  // Les sons brefs (tic, souffle) règlent leur volume et leur filtre à part : on ne les mélange pas au roulement.
  const reglage = () => parametre()
  const brancher = <T,>(suite: T) => suite
  class Audio {
    currentTime = 0
    sampleRate = 8000
    destination = {}
    state = 'suspended'
    constructor() {
      joue.contextes++
    }
    resume() {
      joue.reveils++
      this.state = 'running'
      return Promise.resolve()
    }
    createOscillator() {
      const frequency = { value: 0 }
      return { type: '', frequency, connect: brancher, start: () => joue.notes.push(frequency.value), stop: () => {} }
    }
    createGain() {
      const gain = parametre(joue.volumes)
      return { gain, connect: brancher }
    }
    createBiquadFilter() {
      return { type: '', frequency: parametre(joue.filtres), Q: reglage(), connect: brancher }
    }
    createBuffer(_canaux: number, longueur: number) {
      const donnees = new Float32Array(longueur)
      return { getChannelData: () => donnees }
    }
    createBufferSource() {
      // Une source en boucle est le roulement ; une source qu'on arrête est un souffle.
      const source = {
        buffer: null as unknown,
        loop: false,
        connect: brancher,
        start: () => {
          if (source.loop) joue.boucles++
        },
        stop: () => joue.souffles++,
      }
      return source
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

const dernier = (valeurs: number[]) => valeurs[valeurs.length - 1]

describe('le son du trajet', () => {
  it('ne réveille pas l’audio tant que l’embarcation n’a pas roulé', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(0, 2006, true)
    sonDuTrajet(0.2, 2006, true)
    expect(joue.contextes).toBe(0)
  })

  it('fait entendre le roulement dès que l’embarcation roule, plus fort et plus clair quand elle va vite', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(5, 2006, true)
    expect(joue.contextes).toBe(1)
    expect(joue.reveils).toBe(1)
    expect(joue.boucles).toBe(1)
    const lent = { volume: dernier(joue.volumes), filtre: dernier(joue.filtres) }
    sonDuTrajet(30, 2006, true)
    expect(dernier(joue.volumes)).toBeGreaterThan(lent.volume)
    expect(dernier(joue.filtres)).toBeGreaterThan(lent.filtre)
    // Une seule boucle de bruit pour toute la visite.
    expect(joue.boucles).toBe(1)
  })

  it('retombe au silence à l’arrêt', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(12, 2010, true)
    sonDuTrajet(0, 2010, true)
    expect(dernier(joue.volumes)).toBe(0)
  })

  it('joue une note par année traversée, de plus en plus aiguë', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(10, 2010.2, true)
    sonDuTrajet(10, 2010.4, true)
    sonDuTrajet(10, 2011.1, true)
    sonDuTrajet(10, 2030, true)
    expect(joue.notes).toHaveLength(3)
    expect(joue.notes[1]).toBeGreaterThan(joue.notes[0])
    expect(joue.notes[2]).toBeGreaterThan(joue.notes[1])
  })

  it('se tait quand le son est coupé ou en pause, sans rattraper les années manquées', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(10, 2010, true)
    expect(joue.notes).toHaveLength(1)
    sonDuTrajet(10, 2011, false)
    sonDuTrajet(10, 2012, false)
    expect(joue.notes).toHaveLength(1)
    expect(dernier(joue.volumes)).toBe(0)
    sonDuTrajet(10, 2012.2, true)
    expect(joue.notes).toHaveLength(1)
  })

  it('souffle une fois quand l’embarcation prend de la vitesse, pas tant qu’elle y reste', async () => {
    const joue = fauxAudio()
    const { sonDuTrajet } = await charger()
    sonDuTrajet(3, 2010, true)
    expect(joue.souffles).toBe(0)
    sonDuTrajet(12, 2010, true)
    sonDuTrajet(20, 2010, true)
    sonDuTrajet(30, 2010, true)
    expect(joue.souffles).toBe(1)
    // Elle ralentit, s'arrête, puis repart : un second souffle.
    sonDuTrajet(2, 2010, true)
    sonDuTrajet(14, 2010, true)
    expect(joue.souffles).toBe(2)
  })

  it('laisse la visite continuer sur une machine sans audio', async () => {
    const { sonDuTrajet, chime } = await charger()
    expect(() => sonDuTrajet(20, 2015, true)).not.toThrow()
    expect(() => chime()).not.toThrow()
  })
})

// Une fausse piste audio : elle note si elle joue, sans rien jouer.
function faussePiste({ refuse = false } = {}) {
  const pistes: { src: string; loop: boolean; volume: number; paused: boolean }[] = []
  class Piste {
    loop = false
    volume = 1
    paused = true
    constructor(public src: string) {
      pistes.push(this)
    }
    play() {
      if (refuse) return Promise.reject(new Error('pas de geste du visiteur'))
      this.paused = false
      return Promise.resolve()
    }
    pause() {
      this.paused = true
    }
  }
  vi.stubGlobal('Audio', Piste)
  return pistes
}

describe('la musique', () => {
  it('n’a le droit de jouer qu’après un geste, son activé, hors pause, onglet à l’écran', async () => {
    const { musiquePermise } = await charger()
    const tout = { geste: true, son: true, pause: false, cache: false }
    expect(musiquePermise(tout)).toBe(true)
    expect(musiquePermise({ ...tout, geste: false })).toBe(false)
    expect(musiquePermise({ ...tout, son: false })).toBe(false)
    expect(musiquePermise({ ...tout, pause: true })).toBe(false)
    expect(musiquePermise({ ...tout, cache: true })).toBe(false)
  })

  it('démarre en boucle, sans bruit, puis monte doucement', async () => {
    vi.useFakeTimers()
    const pistes = faussePiste()
    const { musique } = await charger()
    musique(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(pistes).toHaveLength(1)
    expect(pistes[0].src).toContain('audio/weltraum.mp3')
    expect(pistes[0].loop).toBe(true)
    expect(pistes[0].paused).toBe(false)
    expect(pistes[0].volume).toBe(0)
    await vi.advanceTimersByTimeAsync(600)
    const debut = pistes[0].volume
    expect(debut).toBeGreaterThan(0)
    await vi.advanceTimersByTimeAsync(6000)
    // Elle reste discrète : un quart du volume au plus.
    expect(pistes[0].volume).toBeGreaterThan(debut)
    expect(pistes[0].volume).toBeLessThanOrEqual(0.25)
    vi.useRealTimers()
  })

  it('se met en pause quand on coupe le son, et reprend la même piste', async () => {
    const pistes = faussePiste()
    const { musique } = await charger()
    musique(true)
    await Promise.resolve()
    musique(false)
    expect(pistes[0].paused).toBe(true)
    musique(true)
    await Promise.resolve()
    expect(pistes).toHaveLength(1)
    expect(pistes[0].paused).toBe(false)
    musique(false)
  })

  it('ne fait rien tant qu’on ne la demande pas', async () => {
    const pistes = faussePiste()
    const { musique } = await charger()
    musique(false)
    expect(pistes).toHaveLength(0)
  })

  it('ne casse rien si le navigateur la refuse, ou s’il n’a pas d’audio', async () => {
    const pistes = faussePiste({ refuse: true })
    const refusee = await charger()
    expect(() => refusee.musique(true)).not.toThrow()
    await Promise.resolve()
    expect(pistes[0].paused).toBe(true)
    vi.unstubAllGlobals()
    const sansAudio = await charger()
    expect(() => sansAudio.musique(true)).not.toThrow()
  })
})
