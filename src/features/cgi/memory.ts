import { isCardId, type CardId } from './ids'

// Ce que la Maison retient d'une visite à l'autre, dans ce navigateur seulement :
// les cartes gardées, ce qu'Obscura a appris de vos choix, et vos jetons.
export type Prefs = Partial<Record<CardId, number>>
export type Saved = { active: CardId[]; prefs: Prefs; chips: number; seen: CardId[]; hands: string[] }

export const KEY = 'cgi-maison-v2'
export const WELCOME = 20

export const fresh = (): Saved => ({ active: [], prefs: {}, chips: WELCOME, seen: [], hands: [] })

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

// En navigation privée, le stockage peut manquer ou refuser : la Maison joue alors sans mémoire.
const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const cards = (value: unknown): CardId[] => (Array.isArray(value) ? [...new Set(value.filter(isCardId))] : [])

// Ce qu'on relit a pu être modifié à la main : on ne garde que ce qui a la bonne forme.
export function load(from: Storage | null = storage()): Saved {
  try {
    const saved = JSON.parse(from?.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (!saved || typeof saved !== 'object') return fresh()
    const prefs: Prefs = {}
    for (const [id, value] of Object.entries(saved.prefs ?? {})) {
      if (isCardId(id) && Number.isFinite(value)) prefs[id] = Math.max(-2.5, Math.min(2.5, Number(value)))
    }
    return {
      active: cards(saved.active),
      prefs,
      chips: Number.isFinite(saved.chips) ? Math.max(0, Math.round(Number(saved.chips))) : WELCOME,
      seen: cards(saved.seen),
      hands: Array.isArray(saved.hands) ? saved.hands.filter((hand) => typeof hand === 'string').slice(0, 8) : [],
    }
  } catch {
    return fresh()
  }
}

export function save({ active, prefs, chips, seen, hands }: Saved, to: Storage | null = storage()) {
  try {
    to?.setItem(KEY, JSON.stringify({ active, prefs, chips, seen, hands }))
  } catch {
    // Stockage plein ou refusé : la partie continue, sans mémoire.
  }
}
