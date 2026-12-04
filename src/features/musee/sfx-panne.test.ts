import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../test/navigateur'

// Un faux contexte audio qui note tout ce qu'on lui demande : les sources lancées, les notes, les réglages.
function fauxAudio() {
  const journal = { sources: 0, notes: [] as number[], types: [] as string[], reglages: 0, arrets: 0 }
  const parametre = () => {
    const p = { value: 0 } as Record<string, unknown>
    for (const nom of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) {
      p[nom] = (valeur: number) => {
        journal.reglages++
        p.value = valeur
        return p
      }
    }
    return p
  }
  const noeud = () => ({ connect: <T>(suite: T) => suite })
  class Audio {
    currentTime = 3
    sampleRate = 8000
    destination = {}
    state = 'running'
    createBuffer(_canaux: number, longueur: number) {
      const donnees = new Float32Array(longueur)
      return { getChannelData: () => donnees }
    }
    createBufferSource() {
      return { ...noeud(), buffer: null, loop: false, start: () => journal.sources++, stop: () => journal.arrets++ }
    }
    createBiquadFilter() {
      return { ...noeud(), type: '', frequency: parametre(), Q: parametre() }
    }
    createGain() {
      return { ...noeud(), gain: parametre() }
    }
    createOscillator() {
      const osc = { ...noeud(), type: '', frequency: parametre(), start: () => {}, stop: () => journal.arrets++ }
      return new Proxy(osc, {
        set(cible, cle, valeur) {
          if (cle === 'type') journal.types.push(valeur)
          return Reflect.set(cible, cle, valeur)
        },
        get(cible, cle) {
          if (cle === 'start') return () => journal.notes.push(cible.frequency.value as number)
          return Reflect.get(cible, cle)
        },
      })
    }
    resume() {
      return Promise.resolve()
    }
  }
  vi.stubGlobal('AudioContext', Audio)
  return journal
}

async function charger() {
  fauxNavigateur()
  return import('./sfx')
}

afterEach(() => vi.unstubAllGlobals())

describe('les sons de la panne', () => {
  it('brouille le signal par à-coups, avec une alarme carrée qui hésite entre deux notes', async () => {
    const journal = fauxAudio()
    const { sonBrouillage } = await charger()
    sonBrouillage(1.8)
    // Une source de bruit, et une alarme.
    expect(journal.sources).toBe(1)
    expect(journal.types).toContain('square')
    // Des dizaines de sauts de fréquence et de coupures en moins de deux secondes.
    expect(journal.reglages).toBeGreaterThan(40)
    expect(journal.arrets).toBe(2)
  })

  it('fend le verre : un claquement, puis quatre éclats de plus en plus aigus', async () => {
    const journal = fauxAudio()
    const { sonFissure } = await charger()
    sonFissure()
    expect(journal.sources).toBe(1)
    expect(journal.notes).toEqual([2600, 3300, 4000, 4700])
  })

  it('reste muet, sans erreur, sur une machine sans audio', async () => {
    const { sonBrouillage, sonFissure } = await charger()
    expect(() => sonBrouillage()).not.toThrow()
    expect(() => sonFissure()).not.toThrow()
  })
})
