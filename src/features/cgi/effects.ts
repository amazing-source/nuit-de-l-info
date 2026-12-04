import { useQuality, type Tier } from '../../lib/quality'
import { useVisit } from '../musee/state'
import type { CardId } from './ids'

// Ce que font vraiment les cartes : chaque carte en jeu change tout le musée, tout de suite.
// Sept cartes posent un attribut data-cgi-* sur <html> (les règles sont dans door.css, de notre côté) ;
// trois autres actionnent ce que le musée sait déjà faire : la pause, le mode sobre, la visite sans chrono.

export const ATTRIBUTES: Partial<Record<CardId, string>> = {
  'cartel-geant': 'data-cgi-texte',
  'lecture-facile': 'data-cgi-facile',
  'contraste-royal': 'data-cgi-contraste',
  'pleine-lumiere': 'data-cgi-lumiere',
  'salle-calme': 'data-cgi-calme',
  'grandes-portes': 'data-cgi-portes',
  'fil-d-ariane': 'data-cgi-ariane',
}

// Ce que la Maison a changé, pour le rendre tel quel quand la carte quitte la table.
const before: { paused: boolean | null; tier: Tier | null; chrono: boolean | null } = { paused: null, tier: null, chrono: null }

type Root = { toggleAttribute: (name: string, force: boolean) => unknown }

export function applyCards(active: readonly CardId[], root: Root = document.documentElement) {
  for (const [id, attribute] of Object.entries(ATTRIBUTES)) root.toggleAttribute(attribute, active.includes(id as CardId))

  // « Visite lente » : la pause du musée, qui arrête les animations et le temps.
  const quality = useQuality.getState()
  if (active.includes('visite-lente')) {
    before.paused ??= quality.paused
    if (!quality.paused) useQuality.setState({ paused: true })
  } else if (before.paused !== null) {
    useQuality.setState({ paused: before.paused })
    before.paused = null
  }

  // « Salle calme » : le mode sobre du musée.
  if (active.includes('salle-calme')) {
    before.tier ??= quality.tier
    useQuality.setState({ tier: 'low' })
  } else if (before.tier !== null) {
    useQuality.setState({ tier: before.tier })
    before.tier = null
  }

  // « Temps suspendu » : la visite sans chrono, rien ne s'efface (WCAG 2.2.1).
  const visit = useVisit.getState()
  if (active.includes('temps-suspendu')) {
    before.chrono ??= visit.sansChrono
    if (!visit.sansChrono) visit.toggleSansChrono()
  } else if (before.chrono !== null) {
    if (visit.sansChrono !== before.chrono) visit.toggleSansChrono()
    before.chrono = null
  }

  setAudioguide(active.includes('audioguide'))
}

// --- L'audioguide : la synthèse vocale du navigateur lit ce qui prend le focus ou ce qu'on sélectionne. ---
let listening = false

export function speak(text: string) {
  if (typeof speechSynthesis === 'undefined') return
  const clean = text.split(/\s+/).join(' ').trim().slice(0, 400)
  if (!clean) return
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(clean)
  utterance.lang = 'fr-FR'
  utterance.rate = 0.95
  speechSynthesis.speak(utterance)
}

type Spoken = { getAttribute?: (name: string) => string | null; innerText?: string } | null
export const onFocus = (event: { target: unknown }) => {
  const element = event.target as Spoken
  speak(element?.getAttribute?.('aria-label') ?? element?.innerText ?? '')
}

export const onSelect = () => {
  const text = String(document.getSelection() ?? '')
  if (text.trim().length > 2) speak(text)
}

function setAudioguide(on: boolean) {
  if (on === listening || typeof document === 'undefined' || !document.addEventListener) return
  listening = on
  const wire = on ? 'addEventListener' : 'removeEventListener'
  document[wire]('focusin', onFocus)
  document[wire]('pointerup', onSelect)
  document[wire]('keyup', onSelect)
  if (on) speak('Audioguide activé. Sélectionnez un texte, ou avancez avec la touche Tab, pour l’entendre.')
  else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}
