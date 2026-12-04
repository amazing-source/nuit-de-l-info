import type { ReactNode } from 'react'
import { vi } from 'vitest'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

// De quoi tester la salle des jeux sous Node : une fausse page et une fausse fenêtre, qui notent ce qu'on leur demande.

type Listener = (event: unknown) => void

// Un registre d'écouteurs : on y branche comme sur window ou document, et le test déclenche lui-même les événements.
function emitter() {
  const listeners = new Map<string, Set<Listener>>()
  return {
    addEventListener: (type: string, listener: Listener) => void listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
    removeEventListener: (type: string, listener: Listener) => void listeners.get(type)?.delete(listener),
    fire: (type: string, event: unknown = {}) => listeners.get(type)?.forEach((listener) => listener(event)),
    count: (type: string) => listeners.get(type)?.size ?? 0,
  }
}

// Un élément de page : il répond à `closest` pour les sélecteurs qu'on lui donne.
export const element = (...matches: string[]) => ({ closest: (selector: string) => (matches.some((match) => selector.includes(match)) ? {} : null) })

export function fakePage() {
  const events = emitter()
  const attributes = new Set<string>()
  const state = { selection: '', under: null as unknown, main: false, visibilityState: 'visible', focused: [] as string[], scrolled: [] as string[] }
  const node = (name: string) => ({
    focus: () => void state.focused.push(name),
    scrollIntoView: () => void state.scrolled.push(name),
    querySelector: (selector: string) => node(`${name} ${selector}`),
  })
  const document = {
    ...events,
    documentElement: { toggleAttribute: (name: string, force: boolean) => (force ? attributes.add(name) : attributes.delete(name)) },
    getSelection: () => state.selection,
    elementFromPoint: () => state.under,
    querySelector: (selector: string) => (selector === 'main' ? (state.main ? {} : null) : node(selector)),
    getElementById: (id: string) => (id === 'absent' ? null : node(id)),
    get visibilityState() {
      return state.visibilityState
    },
  }
  return { document, attributes, state, fire: events.fire, count: events.count }
}

export function fakeWindow({ search = '', media = [] as string[] } = {}) {
  const events = emitter()
  const viewport = { ...emitter(), scale: 1 }
  const clock = { now: 0, ticks: [] as (() => void)[], cleared: 0 }
  const window = {
    ...events,
    location: { search, href: `https://musee.test/visite${search}#haut` },
    history: { state: null, replaceState: vi.fn() },
    matchMedia: (query: string) => ({ matches: media.some((wanted) => query.includes(wanted)) }),
    performance: { now: () => clock.now },
    setInterval: (tick: () => void) => clock.ticks.push(tick),
    clearInterval: () => void clock.cleared++,
    visualViewport: viewport,
    navigator: { clipboard: { writeText: vi.fn(async (_text: string) => {}) } },
  }
  return { window: window as unknown as Window & typeof window, clock, viewport, fire: events.fire, count: events.count }
}

// Un faux stockage du navigateur.
export function fakeStorage(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start))
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), data }
}

// Charge les modules de la salle devant un faux navigateur. Chaque appel repart de modules neufs : magasins vides.
export async function enter(machine: Machine & { saved?: object } = {}) {
  fauxNavigateur(machine)
  const page = fakePage()
  const storage = fakeStorage(machine.saved ? { 'cgi-maison-v2': JSON.stringify(machine.saved) } : {})
  vi.stubGlobal('document', page.document)
  vi.stubGlobal('localStorage', storage)
  const [visit, quality, sfx, signals, entrance, store, roulette, floor] = await Promise.all([
    import('../../musee/state'),
    import('../../../lib/quality'),
    import('../../musee/sfx'),
    import('../signals'),
    import('../entrance'),
    import('../store'),
    import('../roulette'),
    import('../floor'),
  ])
  return { page, storage, ...visit, ...quality, ...sfx, ...signals, ...entrance, ...store, ...roulette, ...floor }
}

// Un générateur qui rend les valeurs données, l'une après l'autre, puis recommence.
export const sequence = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

// Les éléments créés pendant un rendu, pour « cliquer » sans navigateur : on appelle ce que leur onClick déclenche.
type Rendered = { type: string; props: Record<string, unknown> & { children?: ReactNode } }

export function spyOnElements() {
  const elements: Rendered[] = []
  const spy =
    (real: (...args: unknown[]) => unknown) =>
    (type: unknown, props: Rendered['props'], ...rest: unknown[]) => {
      if (typeof type === 'string') elements.push({ type, props })
      return real(type, props, ...rest)
    }
  vi.doMock('react/jsx-dev-runtime', async (original) => {
    const real = await original<Record<string, (...args: unknown[]) => unknown>>()
    return { ...real, jsxDEV: spy(real.jsxDEV) }
  })
  vi.doMock('react/jsx-runtime', async (original) => {
    const real = await original<Record<string, (...args: unknown[]) => unknown>>()
    return { ...real, jsx: spy(real.jsx), jsxs: spy(real.jsxs) }
  })
  return elements
}

export const textOf = (child: unknown): string => {
  if (typeof child === 'string' || typeof child === 'number') return String(child)
  if (Array.isArray(child)) return child.map(textOf).join('')
  if (child && typeof child === 'object' && 'props' in child) return textOf((child as { props: { children?: unknown } }).props.children)
  return ''
}

export const find = (elements: Rendered[], type: string, text = '') => {
  const found = elements.filter((rendered) => rendered.type === type && textOf(rendered.props.children).includes(text)).at(-1)
  if (!found) throw new Error(`pas de <${type}> « ${text} »`)
  return found.props
}

export const click = (elements: Rendered[], text: string, type = 'button') => {
  const event = { preventDefault: vi.fn() }
  ;(find(elements, type, text).onClick as (e: unknown) => void)(event)
  return event
}

// Le texte d'un HTML, sans les balises : ce qu'on lirait à l'écran.
export const read = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
