import { afterEach, describe, expect, it, vi } from 'vitest'

// Un faux contexte audio : il note ce qu'on lui demande de jouer, sans rien jouer.
function fauxAudio() {
  const joue = { contextes: 0, notes: [] as number[], volumes: [] as number[], filtres: [] as number[], boucles: 0, reveils: 0 }
  const parametre = (cibles?: number[]) => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: (cible: number) => cibles?.push(cible),
  })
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
      return { gain: parametre(joue.volumes), connect: brancher }
    }
    createBiquadFilter() {
      return { type: '', frequency: parametre(joue.filtres), connect: brancher }
    }
    createBuffer(_canaux: number, longueur: number) {
      const donnees = new Float32Array(longueur)
      return { getChannelData: () => donnees }
    }
    createBufferSource() {
      return { buffer: null as unknown, loop: false, connect: brancher, start: () => joue.boucles++ }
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

  it('laisse la visite continuer sur une machine sans audio', async () => {
    const { sonDuTrajet, chime } = await charger()
    expect(() => sonDuTrajet(20, 2015, true)).not.toThrow()
    expect(() => chime()).not.toThrow()
  })
})
