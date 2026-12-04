import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { fauxNavigateur } from '../../test/navigateur'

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
