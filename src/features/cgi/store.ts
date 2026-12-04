import { create } from 'zustand'
import { useVisit } from '../musee/state'
import { cardById } from './cards'
import { chance } from './chance'
import { announce, deal, evaluateHand, learn, type Dealt } from './croupier'
import { applyCards } from './effects'
import type { CardId } from './ids'
import { fresh, load, save, type Saved } from './memory'
import { forgetSignals, readSignals } from './signals'
import { play } from './sound'
import { consumeTicket, decodeTicket } from './ticket'

// La partie. Les jetons récompensent ce qu'on découvre ; ils ne s'échangent contre rien et ne débloquent rien :
// toutes les adaptations sont offertes, tout de suite, quel que soit le solde. Aucun argent réel, aucune mise perdue.

export type Entry = { n: number; why: string }
export type Cashed = 'ok' | 'billet' | 'invalid'

type Game = Saved & {
  hand: Dealt[]
  // Obscura a abattu son jeu : ses raisons sont visibles sur chaque carte de la main.
  shown: boolean
  // La carte que le visiteur a désignée comme bluff, et s'il avait raison.
  called: { id: CardId; right: boolean } | null
  // Ce que dit Obscura : affiché, et annoncé aux lecteurs d'écran.
  line: string
  // Le relevé de jetons : les derniers gains et leur raison.
  ledger: Entry[]
  jackpot: boolean
  came: boolean
  arrive: (win?: Window) => void
  deal: (random?: () => number) => void
  keep: (id: CardId) => void
  allIn: () => void
  fold: (id: CardId) => void
  drop: (id: CardId) => void
  call: (id: CardId) => void
  show: () => void
  award: (n: number, why: string) => void
  cash: (code: string) => Cashed
  reset: () => void
}

const named = (id: CardId) => `« ${cardById(id).name} »`

export const useGame = create<Game>((set, get) => {
  const persist = () => {
    const { active, prefs, chips, seen, hands } = get()
    save({ active, prefs, chips, seen, hands })
  }

  const award = (n: number, why: string) => set({ chips: get().chips + n, ledger: [{ n, why }, ...get().ledger].slice(0, 6) })

  // Après chaque changement du jeu : le musée s'adapte, la main de poker est relue, tout est mémorisé.
  const settle = (line: string) => {
    const { active, hands } = get()
    applyCards(active)
    const combo = evaluateHand(active)
    if (combo && !hands.includes(combo.name)) {
      set({ hands: [...hands, combo.name], jackpot: Boolean(combo.jackpot) })
      award(combo.bonus, combo.name)
      play(combo.jackpot ? 'jackpot' : 'keep')
      line = `${line} ${combo.jackpot ? 'Jackpot ! ' : ''}${combo.name} : ${combo.description} +${combo.bonus} jetons.`
    }
    set({ line })
    persist()
  }

  // Met une carte en jeu. La première fois qu'on essaie une carte, cinq jetons.
  const take = (id: CardId) => {
    const { active, prefs, seen, hand } = get()
    if (active.includes(id)) return false
    set({ active: [...active, id], prefs: learn(prefs, id, 'keep'), hand: hand.filter((dealt) => dealt.id !== id) })
    if (!seen.includes(id)) {
      set({ seen: [...seen, id] })
      award(5, `Première fois : ${cardById(id).name}`)
    }
    return true
  }

  return {
    ...load(),
    hand: [],
    shown: false,
    called: null,
    line: '',
    ledger: [],
    jackpot: false,
    came: false,

    // On entre dans la salle : une main attend sur la table, et un ticket venu de l'adresse est encaissé une fois.
    arrive: (win = window) => {
      play('door')
      if (!get().hand.length) get().deal()
      if (get().came) return
      set({ came: true })
      const code = consumeTicket(win)
      if (code) get().cash(code)
    },

    deal: (random = chance) => {
      const signals = readSignals()
      const hand = deal(signals, get().prefs, get().active, random)
      play('deal')
      set({ hand, shown: false, called: null, line: announce(hand, signals) })
    },

    keep: (id) => {
      if (!take(id)) return
      play('keep')
      settle(`${named(id)} est en jeu. ${cardById(id).effect}`)
    },

    // Tapis : toute la main d'un seul geste, pour qui chaque clic coûte.
    allIn: () => {
      const ids = get().hand.map((dealt) => dealt.id)
      if (!ids.length) return
      ids.forEach(take)
      play('keep')
      settle(`Tapis ! ${ids.length > 1 ? `Les ${ids.length} cartes sont` : 'La carte est'} en jeu : tout le musée vient de changer.`)
    },

    fold: (id) => {
      play('fold')
      set({
        prefs: learn(get().prefs, id, 'fold'),
        hand: get().hand.filter((dealt) => dealt.id !== id),
        line: `Couché. Je retiens que ${named(id)} ne vous sert pas.`,
      })
      persist()
    },

    drop: (id) => {
      set({ active: get().active.filter((active) => active !== id), prefs: learn(get().prefs, id, 'drop') })
      settle(`${named(id)} quitte votre jeu. Je la proposerai moins souvent.`)
    },

    // « Bluff ! » : le visiteur désigne la carte pour laquelle Obscura n'a aucun indice. Elle abat alors son jeu.
    call: (id) => {
      const { hand, shown } = get()
      const dealt = hand.find((d) => d.id === id)
      const bluffs = hand.filter((d) => d.bluff)
      if (!dealt || !bluffs.length || shown) return
      set({ shown: true, called: { id, right: dealt.bluff } })
      if (dealt.bluff) {
        award(10, 'Bluff démasqué')
        play('bluff')
        set({ line: `Bien vu : ${named(id)} était du bluff, je n’avais aucun indice. +10 jetons. Mes raisons sont sur la table.` })
      } else {
        const truth = bluffs.map((d) => named(d.id)).join(' et ')
        set({ line: `Raté : pour ${named(id)}, j’avais un indice. Mon bluff, c’était ${truth}. Mes raisons sont sur la table.` })
      }
      persist()
    },

    show: () => set({ shown: true, line: 'Cartes sur table : voici ma raison pour chaque carte.' }),

    award: (n, why) => {
      award(n, why)
      persist()
    },

    // La caisse : un ticket de caisse remet ses cartes en jeu. Le billet d'entrée du musée, lui, vaut 46 jetons, une fois.
    cash: (code) => {
      const clean = code.trim().toUpperCase()
      if (clean && clean === useVisit.getState().billet && !get().hands.includes('billet')) {
        set({ hands: [...get().hands, 'billet'] })
        award(46, 'Billet d’entrée du musée')
        set({ line: 'Votre billet d’entrée du musée ! La Maison vous offre 46 jetons : un par année jusqu’en 2046, plus les intérêts.' })
        persist()
        return 'billet'
      }
      const ids = decodeTicket(clean)
      if (!ids) return 'invalid'
      set({ active: ids, seen: [...new Set([...get().seen, ...ids])], hand: get().hand.filter((dealt) => !ids.includes(dealt.id)) })
      play('keep')
      settle(
        ids.length
          ? `Ticket encaissé : ${ids.length > 1 ? `${ids.length} cartes` : 'une carte'} de retour en jeu. Le musée est réglé comme vous l’aimez.`
          : 'Ticket encaissé : il était vide, votre jeu aussi.',
      )
      return 'ok'
    },

    // Tout oublier : les cartes, ce qu'Obscura a appris, ce qu'elle a observé, les jetons.
    reset: () => {
      forgetSignals()
      set({ ...fresh(), hand: [], shown: false, called: null, ledger: [], jackpot: false })
      settle('Le sabot est remis à zéro : j’ai tout oublié de vous.')
    },
  }
})
