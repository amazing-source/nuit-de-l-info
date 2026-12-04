import { CARDS, FAMILIES, cardById, type Card, type Family } from './cards'
import type { CardId } from './ids'
import type { Prefs } from './memory'
import type { SignalName, Signals } from './signals'

// Le cerveau d'Obscura, croupière : un bandit contextuel qui apprend dans le navigateur.
// Contexte : les gestes comptés pendant la visite. Actions : les cartes. Récompense : garder (+) ou se coucher (−).
// Rien que des calculs, sans navigateur : tout est testé dans croupier.test.ts.

// Au-delà de quelques événements, un signal n'en dit pas plus : x / (x + k).
const SATURATION: Record<SignalName, number> = {
  missedClicks: 3,
  rageClicks: 1,
  zoom: 2,
  keyboard: 8,
  dwell: 3,
  selections: 2,
  lost: 1,
  reducedMotion: 1,
  moreContrast: 1,
}

// Toute carte garde une petite chance : Obscura explore aussi.
export const BASE = 0.15
export const LEARNING_RATE = 0.6
export const PREF_LIMIT = 2.5
export const TEMPERATURE = 0.45
// En dessous de ce poids, Obscura n'a pas d'indice : si elle propose quand même la carte, elle bluffe.
export const TELL = 0.15

export const normalize = (name: SignalName, value: number) => value / (value + SATURATION[name])

export type Scored = { card: Card; score: number; reason: SignalName | null; weight: number }

export function scoreCards(signals: Signals, prefs: Prefs): Scored[] {
  return CARDS.map((card) => {
    let score = BASE + (prefs[card.id] ?? 0)
    let reason: SignalName | null = null
    let weight = 0
    for (const [name, affinity] of Object.entries(card.affinity) as [SignalName, number][]) {
      const part = affinity * normalize(name, signals[name])
      score += part
      if (part > weight) {
        weight = part
        reason = name
      }
    }
    return { card, score, reason: weight > TELL ? reason : null, weight }
  })
}

// Les cotes : la probabilité qu'Obscura tire chaque carte en premier (softmax des scores). Affichées telles quelles.
export function probabilities(scored: Scored[], temperature = TEMPERATURE): { id: CardId; p: number }[] {
  const max = Math.max(...scored.map((s) => s.score))
  const exps = scored.map((s) => Math.exp((s.score - max) / temperature))
  const total = exps.reduce((a, b) => a + b, 0)
  return scored.map((s, i) => ({ id: s.card.id, p: exps[i] / total }))
}

export type Dealt = { id: CardId; reason: SignalName | null; p: number; bluff: boolean }

// Tire une carte du lot selon les cotes, et la retire : la donne se fait sans remise.
function draw(pool: Scored[], random: () => number): Scored {
  const odds = probabilities(pool)
  let r = random()
  let index = pool.length - 1
  for (let i = 0; i < odds.length; i++) {
    r -= odds[i].p
    if (r <= 0) {
      index = i
      break
    }
  }
  return pool.splice(index, 1)[0]
}

// La donne : jusqu'à deux cartes qu'Obscura a « lues » dans vos gestes, et le reste tiré à l'aveugle.
// Une carte à l'aveugle au milieu de cartes lues, c'est son bluff : elle la présente avec le même aplomb,
// sans le moindre indice. C'est aussi sa façon d'explorer, et de vous faire découvrir autre chose.
export function deal(signals: Signals, prefs: Prefs, exclude: readonly CardId[], random: () => number, n = 3): Dealt[] {
  const pool = scoreCards(signals, prefs).filter((s) => !exclude.includes(s.card.id))
  const odds = new Map(probabilities(pool).map((o) => [o.id, o.p]))
  const read = pool.filter((s) => s.reason)
  const blind = pool.filter((s) => !s.reason)
  const hand: Scored[] = []
  while (hand.length < n - 1 && read.length) hand.push(draw(read, random))
  while (hand.length < n && blind.length) hand.push(draw(blind, random))
  while (hand.length < n && read.length) hand.push(draw(read, random))
  // Mélangée, pour que le bluff ne soit pas toujours la dernière carte.
  for (let i = hand.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[hand[i], hand[j]] = [hand[j], hand[i]]
  }
  const hasRead = hand.some((s) => s.reason)
  return hand.map((s) => ({ id: s.card.id, reason: s.reason, p: odds.get(s.card.id) ?? 0, bluff: hasRead && !s.reason }))
}

export type Outcome = 'keep' | 'fold' | 'drop'

// Elle apprend de chaque choix : garder renforce la carte, se coucher ou la retirer l'affaiblit.
export function learn(prefs: Prefs, id: CardId, outcome: Outcome): Prefs {
  const delta = outcome === 'keep' ? LEARNING_RATE : outcome === 'fold' ? -LEARNING_RATE : -LEARNING_RATE / 2
  return { ...prefs, [id]: Math.max(-PREF_LIMIT, Math.min(PREF_LIMIT, (prefs[id] ?? 0) + delta)) }
}

export type Combo = { name: string; bonus: number; description: string; jackpot?: boolean }

// Les mains de poker : elles récompensent le fait d'essayer toutes les familles d'adaptations.
export function evaluateHand(active: readonly CardId[]): Combo | null {
  const counts = new Map<Family, number>()
  for (const id of active) counts.set(cardById(id).family, (counts.get(cardById(id).family) ?? 0) + 1)
  const sizes = [...counts.values()]
  const pairs = sizes.filter((n) => n >= 2).length
  if (counts.size === Object.keys(FAMILIES).length) {
    return { name: 'Quinte royale', bonus: 100, description: 'Une carte de chaque famille : le musée est taillé pour vous.', jackpot: true }
  }
  if (pairs >= 2) return { name: 'Double paire', bonus: 25, description: 'Deux familles avec deux cartes chacune.' }
  if (sizes.some((n) => n >= 3)) return { name: 'Brelan', bonus: 15, description: 'Trois cartes de la même famille.' }
  if (pairs === 1) return { name: 'Paire', bonus: 10, description: 'Deux cartes de la même famille.' }
  return null
}

const plural = (n: number, one: string, many: string) => (n > 1 ? `${n} ${many}` : one)

// Ce qu'Obscura a vu, dit en clair. Toujours un compte, jamais un contenu.
export const REASONS: Record<SignalName, { label: string; seen: (n: number) => string }> = {
  missedClicks: { label: 'Clics à côté d’un bouton', seen: (n) => `vous avez cliqué ${plural(n, 'une fois', 'fois')} juste à côté d’un bouton` },
  rageClicks: { label: 'Boutons martelés', seen: () => 'un bouton a semblé vous résister' },
  zoom: { label: 'Zooms sur la page', seen: () => 'vous avez zoomé sur la page' },
  keyboard: { label: 'Appuis sur la touche Tab', seen: (n) => `vous visitez au clavier (${plural(n, 'un appui', 'appuis')} sur Tab)` },
  dwell: { label: 'Lectures longues', seen: () => 'vous prenez le temps de lire' },
  selections: { label: 'Sélections de texte', seen: () => 'vous sélectionnez du texte pour le lire' },
  lost: { label: 'Souvenirs effacés par le chrono', seen: (n) => `le chrono vous a pris ${plural(n, 'un souvenir', 'souvenirs')} du futur` },
  reducedMotion: { label: 'Appareil réglé sur « moins d’animations »', seen: () => 'votre appareil demande moins d’animations' },
  moreContrast: { label: 'Appareil réglé sur « plus de contraste »', seen: () => 'votre appareil demande plus de contraste' },
}

const count = (signals: Signals, name: SignalName) => Math.max(1, Math.round(signals[name]))

// La phrase d'Obscura quand elle pose une main. Elle dit toujours si elle bluffe, jamais sur quelle carte.
export function announce(hand: Dealt[], signals: Signals): string {
  if (!hand.length) return 'Le sabot est vide : toutes les cartes sont déjà dans votre jeu.'
  const read = hand.find((dealt) => dealt.reason)
  if (!read?.reason) {
    return 'Je ne sais encore rien de vous : ces cartes sont tirées à l’aveugle. Je ne bluffe pas, je découvre. Faites vos jeux.'
  }
  const why = REASONS[read.reason].seen(count(signals, read.reason))
  const bluffs = hand.filter((dealt) => dealt.bluff).length
  if (!bluffs) return `J’ai remarqué que ${why}. Cette fois, j’ai un indice pour chaque carte. Faites vos jeux.`
  if (bluffs > 1) return `J’ai remarqué que ${why}. Mais deux de ces cartes sont du bluff : pour elles, je n’ai aucun indice. Faites vos jeux.`
  return `J’ai remarqué que ${why}. Mais une de ces cartes est un bluff : pour elle, je n’ai aucun indice. Faites vos jeux.`
}

// Cartes sur table : la raison d'Obscura pour une carte de la main, telle qu'elle est.
export function explain(dealt: Dealt, signals: Signals): string {
  if (dealt.reason) return `Mon indice : ${REASONS[dealt.reason].seen(count(signals, dealt.reason))}.`
  if (dealt.bluff) return 'Aucun indice : c’était mon bluff. Une carte pour vous faire découvrir autre chose.'
  return 'Aucun indice : tirée à l’aveugle.'
}
