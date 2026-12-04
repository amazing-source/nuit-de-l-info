import { describe, expect, it, vi } from 'vitest'
import { seed } from './chance'
import { CARD_IDS, type CardId } from './ids'
import { fresh, KEY, load, save, WELCOME } from './memory'
import { bars, consumeTicket, decodeTicket, encodeTicket, ticketLink } from './ticket'
import { fakeStorage } from './test/salle'

describe('le ticket de caisse', () => {
  it('tient dans un code court, qui rend exactement les cartes gardées', () => {
    expect(encodeTicket([])).toBe('2046-00-3')
    expect(encodeTicket(['pleine-lumiere'])).toBe('2046-08-N')
    // Toutes les mains possibles : 1 024 tickets, tous relus à l'identique.
    for (let mask = 0; mask < 1 << CARD_IDS.length; mask++) {
      const active = CARD_IDS.filter((_, i) => mask & (1 << i))
      expect(decodeTicket(encodeTicket(active))).toEqual(active)
    }
  })

  it('se lit en minuscules, sans préfixe, sans tirets et avec des espaces autour', () => {
    const active: CardId[] = ['cartel-geant', 'fil-d-ariane', 'audioguide']
    const code = encodeTicket(active)
    expect(decodeTicket(`  ${code.toLowerCase()} `)).toEqual(active)
    expect(decodeTicket(code.replace('2046-', ''))).toEqual(active)
    expect(decodeTicket(code.replaceAll('-', ''))).toEqual(active)
  })

  it('refuse un code faux : mauvaise clé, cartes inconnues, autre chose qu’un ticket', () => {
    expect(decodeTicket('2046-08-A')).toBeNull()
    expect(decodeTicket('2046-ZZ-3')).toBeNull()
    expect(decodeTicket('2046-ABCDE')).toBeNull()
    expect(decodeTicket('')).toBeNull()
    expect(decodeTicket('jackpot')).toBeNull()
  })

  it('donne un lien propre : la même page, sans rien d’autre que le ticket', () => {
    expect(ticketLink(['pleine-lumiere'], 'https://musee.test/visite?tier=low&salle#haut')).toBe('https://musee.test/visite?ticket=2046-08-N')
  })

  it('dessine un code-barres qui dépend du code', () => {
    expect(bars('2046-08-N')).toHaveLength(18)
    expect(bars('2046-08-N').every((width) => width >= 1 && width <= 3)).toBe(true)
    expect(bars('2046-08-N')).not.toEqual(bars('2046-00-3'))
  })

  it('lit un ticket venu de l’adresse, puis l’en retire', () => {
    const win = { location: { href: 'https://musee.test/?tier=low&ticket=2046-08-N' }, history: { state: { a: 1 }, replaceState: vi.fn() } }
    expect(consumeTicket(win)).toBe('2046-08-N')
    const [state, , url] = win.history.replaceState.mock.calls[0]
    expect(state).toEqual({ a: 1 })
    expect(String(url)).toBe('https://musee.test/?tier=low')
    const without = { location: { href: 'https://musee.test/?salle' }, history: { state: null, replaceState: vi.fn() } }
    expect(consumeTicket(without)).toBeNull()
    expect(without.history.replaceState).not.toHaveBeenCalled()
  })
})

describe('la mémoire de la Maison', () => {
  it('commence une partie neuve quand il n’y a rien, ou rien de lisible', () => {
    expect(load(null)).toEqual(fresh())
    expect(load(fakeStorage())).toEqual(fresh())
    expect(load(fakeStorage({ [KEY]: 'pas du json' }))).toEqual(fresh())
    expect(load(fakeStorage({ [KEY]: '"une phrase"' }))).toEqual(fresh())
    expect(fresh().chips).toBe(WELCOME)
  })

  it('ne garde de ce qu’elle relit que ce qui a la bonne forme', () => {
    const saved = {
      active: ['audioguide', 'machine-a-sous', 'audioguide', 7],
      prefs: { audioguide: 9, 'salle-calme': -0.6, intrus: 1, 'cartel-geant': 'beaucoup' },
      chips: 41.6,
      seen: 'tout',
      hands: ['Paire', 3, ...Array.from({ length: 12 }, (_, i) => `main ${i}`)],
    }
    const loaded = load(fakeStorage({ [KEY]: JSON.stringify(saved) }))
    expect(loaded.active).toEqual(['audioguide'])
    expect(loaded.prefs).toEqual({ audioguide: 2.5, 'salle-calme': -0.6 })
    expect(loaded.chips).toBe(42)
    expect(loaded.seen).toEqual([])
    expect(loaded.hands).toHaveLength(8)
    expect(load(fakeStorage({ [KEY]: '{"chips":"plein"}' })).chips).toBe(WELCOME)
  })

  it('écrit la partie, et continue sans mémoire si le stockage refuse', () => {
    const storage = fakeStorage()
    save({ ...fresh(), active: ['audioguide'], chips: 35 }, storage)
    expect(load(storage)).toMatchObject({ active: ['audioguide'], chips: 35 })
    const refuse = {
      getItem: () => {
        throw new Error('navigation privée')
      },
      setItem: () => {
        throw new Error('plein')
      },
    }
    expect(load(refuse)).toEqual(fresh())
    expect(() => save(fresh(), refuse)).not.toThrow()
    expect(() => save(fresh(), null)).not.toThrow()
  })

  it('lit le stockage du navigateur quand il existe, et s’en passe quand il est interdit', () => {
    vi.stubGlobal('localStorage', fakeStorage({ [KEY]: '{"chips":77}' }))
    expect(load().chips).toBe(77)
    vi.unstubAllGlobals()
    expect(load()).toEqual(fresh())
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('interdit')
      },
    })
    expect(load()).toEqual(fresh())
    Reflect.deleteProperty(globalThis, 'localStorage')
  })
})

describe('le hasard de la Maison', () => {
  it('prend sa graine dans la source de hasard du navigateur, ou à défaut dans l’heure', () => {
    expect(seed({ getRandomValues: <T>(array: T) => ((array as unknown as Uint32Array)[0] = 2046) && array })).toBe(2046)
    const sans = seed({
      getRandomValues: () => {
        throw new Error('pas de hasard')
      },
    })
    expect(Number.isInteger(sans) && sans >= 0 && sans < 0x100000000).toBe(true)
  })
})
