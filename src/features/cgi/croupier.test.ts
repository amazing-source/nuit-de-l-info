import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../test/navigateur'
import { sequence } from './test/salle'

// Le cerveau d'Obscura : des calculs sans navigateur. Les capteurs lisent l'état de la visite, d'où le faux navigateur.
async function load() {
  fauxNavigateur()
  const [croupier, cards, signals, ids] = await Promise.all([import('./croupier'), import('./cards'), import('./signals'), import('./ids')])
  return { ...croupier, ...cards, ...signals, ...ids }
}

afterEach(() => vi.unstubAllGlobals())

describe('les scores', () => {
  it('sans rien avoir observé, donne à chaque carte la même petite chance et aucun indice', async () => {
    const { scoreCards, emptySignals, BASE, CARDS } = await load()
    const scored = scoreCards(emptySignals(), {})
    expect(scored).toHaveLength(CARDS.length)
    expect(scored.every((s) => s.score === BASE && s.reason === null && s.weight === 0)).toBe(true)
  })

  it('lit un indice dans le geste qui pèse le plus, et sature : douze Tab ne valent pas douze fois un', async () => {
    const { scoreCards, emptySignals, normalize } = await load()
    const scored = scoreCards({ ...emptySignals(), keyboard: 12, missedClicks: 4 }, {})
    const ariane = scored.find((s) => s.card.id === 'fil-d-ariane')!
    expect(ariane.reason).toBe('keyboard')
    expect(ariane.weight).toBeCloseTo(1.8 * (12 / 20))
    expect(scored.find((s) => s.card.id === 'grandes-portes')!.reason).toBe('missedClicks')
    expect(scored.find((s) => s.card.id === 'audioguide')!.reason).toBeNull()
    expect(normalize('keyboard', 8)).toBe(0.5)
    expect(normalize('keyboard', 800)).toBeLessThan(1)
  })

  it('ajoute ce qu’elle a appris : une carte gardée monte, une carte refusée descend', async () => {
    const { scoreCards, emptySignals, BASE } = await load()
    const scored = scoreCards(emptySignals(), { audioguide: 1.2, 'salle-calme': -0.6 })
    expect(scored.find((s) => s.card.id === 'audioguide')!.score).toBeCloseTo(BASE + 1.2)
    expect(scored.find((s) => s.card.id === 'salle-calme')!.score).toBeCloseTo(BASE - 0.6)
  })

  it('transforme les scores en cotes qui font 100 %, la meilleure carte en tête', async () => {
    const { scoreCards, probabilities, emptySignals } = await load()
    const odds = probabilities(scoreCards({ ...emptySignals(), keyboard: 12 }, {}))
    expect(odds.reduce((sum, o) => sum + o.p, 0)).toBeCloseTo(1)
    expect([...odds].sort((a, b) => b.p - a.p)[0].id).toBe('fil-d-ariane')
  })
})

describe('la donne', () => {
  it('à froid, tire trois cartes différentes à l’aveugle, sans bluff, et le dit', async () => {
    const { deal, announce, emptySignals } = await load()
    const hand = deal(emptySignals(), {}, [], sequence(0.1, 0.5, 0.9))
    expect(new Set(hand.map((d) => d.id)).size).toBe(3)
    expect(hand.every((d) => d.reason === null && !d.bluff)).toBe(true)
    expect(hand.every((d) => d.p > 0.09 && d.p < 0.11)).toBe(true)
    expect(announce(hand, emptySignals())).toContain('tirées à l’aveugle')
  })

  it('avec des indices, pose deux cartes lues et une carte de bluff, sans dire laquelle', async () => {
    const { deal, announce, explain, emptySignals } = await load()
    const signals = { ...emptySignals(), keyboard: 12, missedClicks: 4 }
    for (const random of [sequence(0), sequence(0.999999), sequence(0.3, 0.7)]) {
      const hand = deal(signals, {}, [], random)
      expect(hand).toHaveLength(3)
      const bluffs = hand.filter((d) => d.bluff)
      expect(bluffs).toHaveLength(1)
      expect(bluffs[0].reason).toBeNull()
      expect(hand.filter((d) => d.reason)).toHaveLength(2)
      const said = announce(hand, signals)
      expect(said).toContain('une de ces cartes est un bluff')
      expect(said).not.toContain(bluffs[0].id)
      expect(explain(bluffs[0], signals)).toContain('c’était mon bluff')
    }
  })

  it('n’a qu’un indice : une carte lue, deux de bluff', async () => {
    const { deal, announce, emptySignals } = await load()
    const signals = { ...emptySignals(), keyboard: 12 }
    const hand = deal(signals, {}, [], sequence(0.4))
    expect(hand.filter((d) => d.reason)).toEqual([expect.objectContaining({ id: 'fil-d-ariane', reason: 'keyboard' })])
    expect(hand.filter((d) => d.bluff)).toHaveLength(2)
    expect(announce(hand, signals)).toContain('deux de ces cartes sont du bluff')
  })

  it('ne redonne pas une carte déjà en jeu, et s’arrête quand le sabot est vide', async () => {
    const { deal, announce, emptySignals, CARD_IDS } = await load()
    const kept = CARD_IDS.slice(0, 8)
    const hand = deal(emptySignals(), {}, kept, sequence(0.5))
    expect(hand.map((d) => d.id).sort()).toEqual(CARD_IDS.slice(8).sort())
    expect(deal(emptySignals(), {}, CARD_IDS, sequence(0.5))).toEqual([])
    expect(announce([], emptySignals())).toContain('Le sabot est vide')
  })

  it('quand toutes les cartes restantes ont un indice, ne bluffe pas et le dit', async () => {
    const { deal, announce, emptySignals, scoreCards, CARD_IDS } = await load()
    const signals = { ...emptySignals(), keyboard: 12, missedClicks: 6, rageClicks: 3 }
    const blind = scoreCards(signals, {}).filter((s) => !s.reason).map((s) => s.card.id)
    const hand = deal(signals, {}, blind, sequence(0.2))
    expect(hand.length).toBe(Math.min(3, CARD_IDS.length - blind.length))
    expect(hand.some((d) => d.bluff)).toBe(false)
    expect(announce(hand, signals)).toContain('un indice pour chaque carte')
  })
})

describe('ce qu’elle apprend', () => {
  it('garder renforce, se coucher affaiblit, retirer affaiblit moins, et tout reste borné', async () => {
    const { learn, LEARNING_RATE, PREF_LIMIT } = await load()
    expect(learn({}, 'audioguide', 'keep').audioguide).toBe(LEARNING_RATE)
    expect(learn({}, 'audioguide', 'fold').audioguide).toBe(-LEARNING_RATE)
    expect(learn({}, 'audioguide', 'drop').audioguide).toBe(-LEARNING_RATE / 2)
    expect(learn({ audioguide: 2.4 }, 'audioguide', 'keep').audioguide).toBe(PREF_LIMIT)
    expect(learn({ audioguide: -2.4 }, 'audioguide', 'fold').audioguide).toBe(-PREF_LIMIT)
  })
})

describe('les mains de poker', () => {
  it('récompensent le fait d’essayer toutes les familles', async () => {
    const { evaluateHand } = await load()
    expect(evaluateHand([])).toBeNull()
    expect(evaluateHand(['cartel-geant', 'audioguide'])).toBeNull()
    expect(evaluateHand(['cartel-geant', 'lecture-facile'])?.name).toBe('Paire')
    expect(evaluateHand(['visite-lente', 'salle-calme', 'temps-suspendu'])?.name).toBe('Brelan')
    expect(evaluateHand(['cartel-geant', 'lecture-facile', 'contraste-royal', 'pleine-lumiere'])?.name).toBe('Double paire')
    const royale = evaluateHand(['cartel-geant', 'contraste-royal', 'visite-lente', 'grandes-portes', 'audioguide'])
    expect(royale).toMatchObject({ name: 'Quinte royale', bonus: 100, jackpot: true })
  })
})

describe('ce qu’elle dit', () => {
  it('compte ce qu’elle a vu, au singulier comme au pluriel, sans jamais citer un contenu', async () => {
    const { REASONS } = await load()
    expect(REASONS.missedClicks.seen(1)).toContain('une fois')
    expect(REASONS.missedClicks.seen(4)).toContain('4 fois')
    expect(REASONS.keyboard.seen(12)).toContain('12 appuis')
    expect(REASONS.lost.seen(1)).toContain('un souvenir')
    expect(REASONS.lost.seen(2)).toContain('2 souvenirs')
    for (const reason of Object.values(REASONS)) expect(reason.seen(3).length).toBeGreaterThan(10)
  })

  it('explique chaque carte de la main : son indice, son bluff, ou le hasard', async () => {
    const { explain, emptySignals } = await load()
    const signals = { ...emptySignals(), missedClicks: 4 }
    expect(explain({ id: 'grandes-portes', reason: 'missedClicks', p: 0.4, bluff: false }, signals)).toBe('Mon indice : vous avez cliqué 4 fois juste à côté d’un bouton.')
    expect(explain({ id: 'audioguide', reason: null, p: 0.1, bluff: false }, signals)).toContain('tirée à l’aveugle')
  })

  it('nomme une carte comme on la lirait à voix haute', async () => {
    const { fullName, cardById, CARDS, FAMILIES, isCardId } = await load()
    expect(fullName(cardById('cartel-geant'))).toBe('Cartel géant, as de pique')
    expect(fullName(cardById('audioguide'))).toBe('Audioguide, 10 d’étoile')
    expect(new Set(CARDS.map((card) => card.rank)).size).toBe(10)
    expect(CARDS.every((card) => FAMILIES[card.family] && isCardId(card.id))).toBe(true)
    expect(isCardId('machine-a-sous')).toBe(false)
  })
})
