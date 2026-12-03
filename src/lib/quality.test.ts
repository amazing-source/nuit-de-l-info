import { afterEach, describe, expect, it, vi } from 'vitest'

// quality.ts lit le navigateur au chargement : on lui en fabrique un faux, puis on recharge le module.
type Machine = { search?: string; reducedMotion?: boolean; touch?: boolean; cores?: number; memory?: number }

async function charger({ search = '', reducedMotion = false, touch = false, cores = 8, memory = 8 }: Machine = {}) {
  vi.resetModules()
  vi.stubGlobal('window', {
    location: { search },
    matchMedia: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : query.includes('pointer: coarse') ? touch : false,
    }),
  })
  vi.stubGlobal('navigator', { hardwareConcurrency: cores, deviceMemory: memory })
  return import('./quality')
}

afterEach(() => vi.unstubAllGlobals())

describe('niveau de qualité au démarrage', () => {
  it('donne la qualité haute à une machine confortable', async () => {
    const { useQuality } = await charger()
    expect(useQuality.getState().tier).toBe('high')
  })

  it('descend en moyenne sur un écran tactile, peu de cœurs ou peu de mémoire', async () => {
    expect((await charger({ touch: true })).useQuality.getState().tier).toBe('medium')
    expect((await charger({ cores: 4 })).useQuality.getState().tier).toBe('medium')
    expect((await charger({ memory: 4 })).useQuality.getState().tier).toBe('medium')
  })

  it('passe en mode sobre et en pause si la personne a demandé moins d’animations', async () => {
    const { useQuality } = await charger({ reducedMotion: true })
    expect(useQuality.getState().tier).toBe('low')
    expect(useQuality.getState().paused).toBe(true)
  })

  it('respecte le niveau forcé dans l’adresse, même sur une petite machine', async () => {
    const { useQuality, debug } = await charger({ search: '?tier=high&debug', touch: true, cores: 2 })
    expect(useQuality.getState().tier).toBe('high')
    expect(debug).toBe(true)
  })

  it('ignore un niveau forcé qui n’existe pas', async () => {
    const { useQuality } = await charger({ search: '?tier=ultra' })
    expect(useQuality.getState().tier).toBe('high')
  })
})

describe('qualité adaptative pendant la visite', () => {
  it('baisse d’un cran à la fois et ne descend pas sous le mode sobre', async () => {
    const { useQuality } = await charger()
    useQuality.getState().stepDown()
    expect(useQuality.getState().tier).toBe('medium')
    useQuality.getState().stepDown()
    useQuality.getState().stepDown()
    expect(useQuality.getState().tier).toBe('low')
  })

  it('remonte, mais jamais au-dessus du niveau de départ', async () => {
    const { useQuality } = await charger({ touch: true })
    useQuality.getState().stepDown()
    useQuality.getState().stepUp()
    useQuality.getState().stepUp()
    expect(useQuality.getState().tier).toBe('medium')
  })

  it('met en pause et relance les animations', async () => {
    const { useQuality } = await charger()
    expect(useQuality.getState().paused).toBe(false)
    useQuality.getState().togglePaused()
    expect(useQuality.getState().paused).toBe(true)
    useQuality.getState().togglePaused()
    expect(useQuality.getState().paused).toBe(false)
  })

  it('plafonne la densité de pixels selon le niveau', async () => {
    const { DPR } = await charger()
    expect(DPR.low[1]).toBeLessThan(DPR.medium[1])
    expect(DPR.medium[1]).toBeLessThan(DPR.high[1])
  })
})
