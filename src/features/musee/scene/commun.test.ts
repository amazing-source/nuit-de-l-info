import { describe, expect, it } from 'vitest'
import { prng } from './commun'

describe('le hasard reproductible', () => {
  it('donne toujours la même suite pour la même graine : le décor ne change pas d’une visite à l’autre', () => {
    const tirer = prng(2026)
    expect([tirer(), tirer(), tirer()]).toEqual([0.45540769933722913, 0.30849614599719644, 0.6611574492417276])
  })

  it('donne des suites différentes pour des graines différentes', () => {
    expect(prng(2006)()).not.toBe(prng(2046)())
  })

  it('reste entre 0 et 1, sans se répéter tout de suite', () => {
    const tirer = prng(1946)
    const valeurs = Array.from({ length: 2000 }, () => tirer())
    expect(Math.min(...valeurs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...valeurs)).toBeLessThan(1)
    expect(new Set(valeurs).size).toBe(valeurs.length)
  })
})
