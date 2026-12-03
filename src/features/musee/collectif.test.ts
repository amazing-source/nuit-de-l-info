import { describe, expect, it, vi } from 'vitest'
import { compterAncrage, lireAncrages, rang, type Base } from './collectif'

// Une fausse base de données : elle note ce qu'on lui demande et répond ce qu'on lui dit de répondre.
function fausseBase({ total = 7, lignes = [{ piece: 'ozone', total: 12 }], erreur = null as unknown } = {}) {
  const rpc = vi.fn(() => Promise.resolve({ data: erreur ? null : total, error: erreur }))
  const select = vi.fn(() => Promise.resolve({ data: erreur ? null : lignes, error: erreur }))
  const base: Base = { rpc, from: () => ({ select }) }
  return { base: Promise.resolve<Base | null>(base), rpc, select }
}

describe('la mémoire collective', () => {
  it('ajoute un ancrage au souvenir demandé et renvoie le nouveau total', async () => {
    const { base, rpc } = fausseBase({ total: 128 })
    expect(await compterAncrage('grille-pain', base)).toBe(128)
    expect(rpc).toHaveBeenCalledWith('ancrer', { p_piece: 'grille-pain' })
  })

  it('lit le total de chaque souvenir', async () => {
    const { base, select } = fausseBase({
      lignes: [
        { piece: 'ozone', total: 12 },
        { piece: 'memoire', total: 3 },
      ],
    })
    expect(await lireAncrages(base)).toEqual({ ozone: 12, memoire: 3 })
    expect(select).toHaveBeenCalledWith('piece, total')
  })

  it('ne casse rien sans base de données', async () => {
    const aucune = Promise.resolve(null)
    expect(await compterAncrage('ozone', aucune)).toBeNull()
    expect(await lireAncrages(aucune)).toBeNull()
  })

  it('ne casse rien quand la base répond par une erreur', async () => {
    const { base } = fausseBase({ erreur: { message: 'function ancrer does not exist' } })
    expect(await compterAncrage('ozone', base)).toBeNull()
    expect(await lireAncrages(base)).toBeNull()
  })

  it('ne casse rien hors ligne', async () => {
    const coupee = Promise.reject<Base | null>(new Error('réseau coupé'))
    expect(await compterAncrage('ozone', coupee)).toBeNull()
    expect(await lireAncrages(Promise.reject<Base | null>(new Error('réseau coupé')))).toBeNull()
  })

  it('refuse un total qui n’est pas un nombre', async () => {
    const base = Promise.resolve({ rpc: () => Promise.resolve({ data: 'beaucoup', error: null }) } as unknown as Base)
    expect(await compterAncrage('ozone', base)).toBeNull()
  })

  it('écrit le rang du visiteur en français', () => {
    expect(rang(1)).toBe('1re')
    expect(rang(2)).toBe('2e')
    expect(rang(128)).toBe('128e')
  })
})
