import { create } from 'zustand'
import { useQuality } from '../../lib/quality'
import type { Theme } from './data/pieces'
import { PRESENT, SORTIE, SOUVENIRS, STOPS } from './data/stops'
import { chime, sonExamen } from './sfx'

// La mécanique du musée : les souvenirs du futur perdent leur netteté avec le temps.
// Un souvenir ancré par le visiteur ne s'efface plus ; un souvenir à zéro est perdu pour cette visite.
export type Etat = 'fragile' | 'ancre' | 'efface'

// Durée de vie d'un souvenir non ancré, en secondes, à partir de l'entrée dans l'aile du futur.
// Les plus lointains tiennent plus longtemps : un visiteur qui avance d'un bon pas peut tout sauver.
export const DUREES = SOUVENIRS.map((_, i) => 50 + i * 32)

// Pour tester ou faire une démonstration : /?chrono=10 fait passer le temps dix fois plus vite.
const ACCELERATION = Math.max(0, Number(new URLSearchParams(window.location.search).get('chrono')) || 1)

// Pour une démonstration : /?sanschrono ouvre le musée sans limite de temps, rien ne s'efface.
// Le visiteur peut toujours remettre le chrono depuis le plan.
const SANS_CHRONO = new URLSearchParams(window.location.search).has('sanschrono')

type Visite = { enCours: boolean; voix: boolean; theme: Theme | 'tout' }

type State = {
  // Station où se trouve l'embarcation (index dans STOPS), et si elle est en train de rouler.
  active: number
  enRoute: boolean
  // Vrai quand le visiteur examine de près la pièce de la station : la caméra quitte l'embarcation et tourne autour.
  examen: boolean
  saisie: string
  billet: string | null
  nettete: Record<string, number>
  etat: Record<string, Etat>
  futurOuvert: boolean
  // La mémoire collective : combien de visiteurs ont ancré chaque souvenir (vide tant que la base n'a pas répondu).
  collectif: Record<string, number>
  // WCAG 2.2.1 : la limite de temps se désactive.
  sansChrono: boolean
  son: boolean
  plan: boolean
  // Annoncé aux lecteurs d'écran (région aria-live).
  message: string
  visite: Visite
  setActive: (index: number) => void
  setEnRoute: (enRoute: boolean) => void
  examiner: () => void
  quitterExamen: () => void
  setCollectif: (totaux: Record<string, number>) => void
  entrer: (saisie: string) => void
  ancrer: (id: string) => void
  tick: (dt: number) => void
  toggleSansChrono: () => void
  toggleSon: () => void
  setPlan: (open: boolean) => void
  demarrerVisite: () => void
  arreterVisite: () => void
  setVisite: (patch: Partial<Visite>) => void
  recommencer: () => void
}

const neuf = () => ({
  nettete: Object.fromEntries(SOUVENIRS.map((p) => [p.id, 1])),
  etat: Object.fromEntries(SOUVENIRS.map((p) => [p.id, 'fragile' as Etat])),
  futurOuvert: false,
  message: '',
})

// Le billet dépend de ce que le visiteur a saisi : même requête, même billet.
function numeroDeBillet(saisie: string) {
  let h = 2166136261
  for (const c of saisie || 'rien') {
    h ^= c.codePointAt(0)!
    h = Math.imul(h, 16777619)
  }
  return `2046-${(h >>> 0).toString(36).toUpperCase().padStart(5, '0').slice(-5)}`
}

export const useVisit = create<State>((set, get) => ({
  active: 0,
  enRoute: false,
  examen: false,
  saisie: '',
  billet: null,
  ...neuf(),
  collectif: {},
  sansChrono: SANS_CHRONO,
  son: true,
  plan: false,
  visite: { enCours: false, voix: false, theme: 'tout' },

  setActive: (index) => {
    if (index === get().active) return
    // Le temps ne commence à compter que devant le premier souvenir du futur.
    const futurOuvert = get().futurOuvert || (index > PRESENT && index < SORTIE)
    set({ active: index, futurOuvert, examen: false })
  },

  // Dès que l'embarcation repart, on est de nouveau à bord.
  setEnRoute: (enRoute) => set(enRoute ? { enRoute, examen: false } : { enRoute }),

  // On n'examine qu'une pièce, à l'arrêt devant elle, et pas un souvenir déjà effacé : il n'en reste rien à voir.
  examiner: () => {
    const { active, enRoute, etat, son } = get()
    const stop = STOPS[active]
    if (enRoute || stop.kind !== 'piece' || etat[stop.piece.id] === 'efface') return
    if (son) sonExamen(true, stop.piece.year)
    set({ examen: true, plan: false })
  },
  quitterExamen: () => {
    const { examen, active, son } = get()
    if (!examen) return
    const stop = STOPS[active]
    if (son && stop.kind === 'piece') sonExamen(false, stop.piece.year)
    set({ examen: false })
  },
  setCollectif: (totaux) => set({ collectif: { ...get().collectif, ...totaux } }),

  entrer: (saisie) => set({ saisie, billet: numeroDeBillet(saisie) }),

  ancrer: (id) => {
    const { etat, nettete, son } = get()
    if (etat[id] !== 'fragile') return
    const piece = SOUVENIRS.find((p) => p.id === id)
    if (son) chime()
    set({
      etat: { ...etat, [id]: 'ancre' },
      nettete: { ...nettete, [id]: 1 },
      message: piece ? `Souvenir ancré : ${piece.year}, ${piece.title}.` : '',
    })
  },

  tick: (dt) => {
    const state = get()
    if (!state.futurOuvert || state.sansChrono || useQuality.getState().paused) return
    const nettete = { ...state.nettete }
    const etat = { ...state.etat }
    let message = state.message
    let changed = false
    SOUVENIRS.forEach((piece, i) => {
      if (etat[piece.id] !== 'fragile') return
      changed = true
      const next = nettete[piece.id] - (dt * ACCELERATION) / DUREES[i]
      if (next > 0) {
        nettete[piece.id] = next
      } else {
        nettete[piece.id] = 0
        etat[piece.id] = 'efface'
        message = `Un souvenir s'est effacé : ${piece.year}, ${piece.title}.`
      }
    })
    if (!changed) return
    // Si le souvenir qu'on examine vient de s'effacer, il n'y a plus rien à examiner : on revient à bord.
    const stop = STOPS[state.active]
    const perdu = state.examen && stop.kind === 'piece' && etat[stop.piece.id] === 'efface'
    set(perdu ? { nettete, etat, message, examen: false } : { nettete, etat, message })
  },

  toggleSansChrono: () => set({ sansChrono: !get().sansChrono }),
  toggleSon: () => set({ son: !get().son }),
  setPlan: (plan) => set({ plan }),

  // La visite guidée coupe le chrono : on écoute, on ne court pas.
  demarrerVisite: () => set({ visite: { ...get().visite, enCours: true }, sansChrono: true, plan: false }),
  arreterVisite: () => set({ visite: { ...get().visite, enCours: false } }),
  setVisite: (patch) => set({ visite: { ...get().visite, ...patch } }),

  recommencer: () => set({ ...neuf(), saisie: '', billet: null }),
}))
