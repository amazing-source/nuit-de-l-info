import { describe, expect, it } from 'vitest'
import { anneeDe, avancement, BLAGUES, DUREE_MAX, DUREE_MIN, pret, useChargement } from './chargement'

const etat = (avance: Partial<{ code: boolean; charges: number; total: number; fini: boolean }> = {}) => ({
  code: false,
  charges: 0,
  total: 0,
  fini: false,
  ...avance,
})

describe('l’avancement du chargement', () => {
  it('avance doucement avec le temps tant que le code de la scène n’est pas là, sans dépasser 30 %', () => {
    expect(avancement(etat(), 0)).toBe(0)
    expect(avancement(etat(), 3000)).toBeCloseTo(0.5 * 0.3 * 2, 5)
    expect(avancement(etat(), 60000)).toBe(0.3)
  })

  it('compte ensuite les fichiers téléchargés, sans afficher 100 % avant la fin réelle', () => {
    expect(avancement(etat({ code: true }), 0)).toBeCloseTo(0.33, 5)
    expect(avancement(etat({ code: true, charges: 5, total: 10 }), 0)).toBeCloseTo(0.64, 5)
    expect(avancement(etat({ code: true, charges: 10, total: 10 }), 0)).toBeCloseTo(0.95, 5)
    expect(avancement(etat({ code: true, charges: 12, total: 10 }), 0)).toBeCloseTo(0.95, 5)
    expect(avancement(etat({ code: true, charges: 10, total: 10, fini: true }), 0)).toBe(1)
  })

  it('ne recule jamais quand le code arrive après une longue attente', () => {
    expect(avancement(etat({ code: true }), 60000)).toBeGreaterThanOrEqual(avancement(etat(), 60000))
  })
})

describe('quand quitter l’écran de chargement', () => {
  it('pas avant un minimum, pour ne pas clignoter, même si tout est déjà là', () => {
    expect(pret(etat({ fini: true }), DUREE_MIN - 1)).toBe(false)
    expect(pret(etat({ fini: true }), DUREE_MIN)).toBe(true)
  })

  it('et pas après un maximum, même si un fichier traîne', () => {
    expect(pret(etat({ code: true, charges: 3, total: 9 }), DUREE_MAX - 1)).toBe(false)
    expect(pret(etat({ code: true, charges: 3, total: 9 }), DUREE_MAX)).toBe(true)
  })
})

describe('le petit wagon', () => {
  it('roule de 2006 à 2046 avec l’avancement, sans sortir des rails', () => {
    expect(anneeDe(0)).toBe(2006)
    expect(anneeDe(0.5)).toBe(2026)
    expect(anneeDe(1)).toBe(2046)
    expect(anneeDe(-1)).toBe(2006)
    expect(anneeDe(2)).toBe(2046)
  })

  it('a des blagues à raconter pendant l’attente', () => {
    expect(BLAGUES.length).toBeGreaterThanOrEqual(4)
    expect(new Set(BLAGUES).size).toBe(BLAGUES.length)
  })
})

describe('ce que la scène 3D écrit', () => {
  it('le code arrivé, les fichiers comptés, puis la fin', () => {
    const { codeCharge, progres, terminer } = useChargement.getState()
    codeCharge()
    progres(3, 7)
    expect(useChargement.getState()).toMatchObject({ code: true, charges: 3, total: 7, fini: false })
    terminer()
    expect(useChargement.getState().fini).toBe(true)
  })
})
