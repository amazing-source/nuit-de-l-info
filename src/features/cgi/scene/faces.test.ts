import { describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../../test/navigateur'

// La face d'une carte posée sur la table en 3D : ce qui est peint sur sa toile.

async function load() {
  fauxNavigateur()
  const [faces, { cardById }, { PICTOS }] = await Promise.all([import('./faces'), import('../cards'), import('../pictos')])
  return { ...faces, cardById, PICTOS }
}

// Un faux pinceau : il note les textes écrits et les tracés.
function painter() {
  const texts: string[] = []
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn((text: string) => void texts.push(text)),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
  }
  return { ctx, texts }
}

describe('la face d’une carte en 3D', () => {
  it('coupe un nom en lignes sans couper un mot', async () => {
    const { lines } = await load()
    expect(lines('Cartel géant', 13)).toEqual(['Cartel géant'])
    expect(lines('Un nom bien trop long pour une ligne', 13)).toEqual(['Un nom bien', 'trop long', 'pour une', 'ligne'])
  })

  it('peint le rang et la couleur dans deux coins, la famille et le nom, et le pictogramme au trait', async () => {
    const { paintFace, cardById, PICTOS, inkOf } = await load()
    const card = cardById('contraste-royal')
    const { ctx, texts } = painter()
    paintFace(ctx as never, card, (d) => ({ d }) as never)
    expect(texts.filter((text) => text === card.rank)).toHaveLength(2)
    expect(texts.filter((text) => text === '♦')).toHaveLength(2)
    expect(texts).toContain('VUE')
    // Un nom trop long pour une ligne passe sur deux.
    expect(texts.slice(-2)).toEqual(['Contraste', 'royal'])
    // Un trait par chemin du pictogramme, et la moitié pleine du disque.
    expect(ctx.stroke).toHaveBeenCalledTimes(PICTOS['contraste-royal'].length)
    expect(ctx.fill).toHaveBeenCalledTimes(1)
    // Carreau et cœur en rouge, les autres familles à l'encre.
    expect(inkOf(card)).toBe('#c8102e')
    expect(inkOf(cardById('audioguide'))).toBe('#15131a')
  })

  it('se passe du pictogramme quand le navigateur ne sait pas tracer de chemin', async () => {
    const { paintFace, cardById } = await load()
    const { ctx, texts } = painter()
    paintFace(ctx as never, cardById('audioguide'), null)
    expect(ctx.stroke).not.toHaveBeenCalled()
    expect(texts).toContain('Audioguide')
  })
})
