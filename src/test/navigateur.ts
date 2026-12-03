import { vi } from 'vitest'

// Les modules du site lisent le navigateur dès leur chargement (adresse, préférences, machine).
// Sous Node, on leur en fabrique un faux, puis on vide le cache des modules pour qu'ils le relisent.
export type Machine = { search?: string; reducedMotion?: boolean; touch?: boolean; cores?: number; memory?: number }

export function fauxNavigateur({ search = '', reducedMotion = false, touch = false, cores = 8, memory = 8 }: Machine = {}) {
  vi.resetModules()
  vi.stubGlobal('window', {
    location: { search },
    matchMedia: (query: string) => {
      if (query.includes('prefers-reduced-motion')) return { matches: reducedMotion }
      if (query.includes('pointer: coarse')) return { matches: touch }
      return { matches: false }
    },
  })
  vi.stubGlobal('navigator', { hardwareConcurrency: cores, deviceMemory: memory })
}
