import { vi } from 'vitest'

// Un faux contexte audio qui note tout ce qu'on lui demande : les sources de bruit lancées, les notes jouées
// (la fréquence de chaque oscillateur au moment où il démarre), les formes d'onde, les réglages et les arrêts.
// Les tests des sons lisent ce journal : ils vérifient ce qui serait joué, sans rien jouer.
export function fauxAudio() {
  const journal = { sources: 0, notes: [] as number[], types: [] as string[], reglages: 0, arrets: 0 }
  const parametre = () => {
    const p = { value: 0 } as Record<string, unknown>
    for (const nom of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
      p[nom] = (valeur: number) => {
        journal.reglages++
        if (nom !== 'cancelScheduledValues') p.value = valeur
        return p
      }
    }
    return p
  }
  const noeud = () => ({ connect: <T>(suite: T) => suite, disconnect: () => {} })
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
