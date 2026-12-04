import { useVisit } from '../musee/state'

// Les capteurs d'Obscura. Ils comptent des gestes (un clic à côté, une touche Tab, un zoom), jamais un contenu :
// ni le texte lu ou sélectionné, ni l'endroit exact d'un clic. Rien ne quitte le navigateur.

export type SignalName =
  | 'missedClicks'
  | 'rageClicks'
  | 'zoom'
  | 'keyboard'
  | 'dwell'
  | 'selections'
  | 'lost'
  | 'reducedMotion'
  | 'moreContrast'

export type Signals = Record<SignalName, number>

export const emptySignals = (): Signals => ({
  missedClicks: 0,
  rageClicks: 0,
  zoom: 0,
  keyboard: 0,
  dwell: 0,
  selections: 0,
  lost: 0,
  reducedMotion: 0,
  moreContrast: 0,
})

const INTERACTIVE = 'a, button, input, select, textarea, summary, label, [role="button"]'
// La salle des jeux ne s'observe pas elle-même.
const OWN = '.cgi'

let signals = emptySignals()
const listeners = new Set<() => void>()

// Les souvenirs du futur que le chrono du musée a effacés : le signal le plus parlant de ce musée.
const lost = () => Object.values(useVisit.getState().etat).filter((etat) => etat === 'efface').length

export const readSignals = (): Signals => ({ ...signals, lost: lost() })

export function onSignals(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function bump(name: SignalName, amount = 1) {
  signals[name] += amount
  listeners.forEach((listener) => listener())
}

export function forgetSignals() {
  const { reducedMotion, moreContrast } = signals
  signals = { ...emptySignals(), reducedMotion, moreContrast }
  clicks.length = 0
}

type Target = { closest?: (selector: string) => unknown } | null
const inside = (target: unknown, selector: string) => {
  const element = target as Target
  return typeof element?.closest === 'function' && Boolean(element.closest(selector))
}

type Page = { elementFromPoint: (x: number, y: number) => unknown }
const AROUND = [-24, -12, 0, 12, 24]

// Un clic « raté » tombe à côté d'un élément cliquable, à moins de 24 px.
export function nearInteractive(page: Page, x: number, y: number) {
  return AROUND.some((dx) =>
    AROUND.some((dy) => {
      const element = page.elementFromPoint(x + dx, y + dy)
      return inside(element, INTERACTIVE) && !inside(element, OWN)
    }),
  )
}

const clicks: { t: number; x: number; y: number }[] = []

export function pointerDown(event: { target: unknown; clientX: number; clientY: number }, now: number, page: Page) {
  if (inside(event.target, OWN)) return
  if (!inside(event.target, INTERACTIVE) && nearInteractive(page, event.clientX, event.clientY)) bump('missedClicks')
  // Un bouton martelé : trois clics au même endroit en moins de 0,8 s.
  clicks.push({ t: now, x: event.clientX, y: event.clientY })
  while (now - clicks[0].t > 800) clicks.shift()
  if (clicks.filter((click) => Math.hypot(click.x - event.clientX, click.y - event.clientY) < 30).length >= 3) {
    bump('rageClicks')
    clicks.length = 0
  }
}

export function keyDown(event: { target: unknown; key: string; ctrlKey?: boolean; metaKey?: boolean }) {
  if (inside(event.target, OWN)) return
  if (event.key === 'Tab') bump('keyboard')
  if ((event.ctrlKey || event.metaKey) && ['+', '=', '-'].includes(event.key)) bump('zoom')
}

// Une sélection de texte : on ne garde que sa longueur, et seulement le temps de voir qu'elle a changé.
let selected = 0
export function selection(length: number) {
  if (length > 15 && length !== selected) bump('selections')
  selected = length
}

// Branche les capteurs sur la page. Renvoie de quoi les débrancher.
export function startSignals(win: Window = window, doc: Document = document) {
  const media = (query: string) => win.matchMedia(query).matches
  signals.reducedMotion = media('(prefers-reduced-motion: reduce)') ? 1 : 0
  signals.moreContrast = media('(prefers-contrast: more)') || media('(forced-colors: active)') ? 1 : 0

  let last = win.performance.now()
  const touch = () => {
    last = win.performance.now()
  }
  const down = (event: PointerEvent) => {
    touch()
    pointerDown(event, last, doc)
  }
  const key = (event: KeyboardEvent) => {
    touch()
    keyDown(event)
  }
  const up = () => selection(String(doc.getSelection() ?? '').trim().length)
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey) bump('zoom', 0.5)
  }
  const pinch = () => {
    if ((win.visualViewport?.scale ?? 1) > 1.15) bump('zoom', 0.5)
  }
  // Lecture attentive : la page reste à l'écran dix secondes sans un geste.
  const clock = win.setInterval(() => {
    if (doc.visibilityState !== 'visible' || win.performance.now() - last < 10_000) return
    bump('dwell', 0.5)
    touch()
  }, 2_000)

  win.addEventListener('pointerdown', down, { passive: true })
  win.addEventListener('pointerup', up, { passive: true })
  win.addEventListener('keydown', key)
  win.addEventListener('wheel', wheel, { passive: true })
  win.visualViewport?.addEventListener('resize', pinch)
  return () => {
    win.removeEventListener('pointerdown', down)
    win.removeEventListener('pointerup', up)
    win.removeEventListener('keydown', key)
    win.removeEventListener('wheel', wheel)
    win.visualViewport?.removeEventListener('resize', pinch)
    win.clearInterval(clock)
  }
}
