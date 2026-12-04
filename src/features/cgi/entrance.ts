import { create } from 'zustand'
import { applyCards } from './effects'
import { load } from './memory'
import { onSignals, readSignals, startSignals, type Signals } from './signals'

// La porte de la salle des jeux. Ce fichier est chargé avec le musée : il ne contient que la porte,
// les capteurs et de quoi réappliquer les cartes gardées. Toute la salle, elle, attend qu'on entre.

type Door = {
  open: boolean
  // Vrai dès la première entrée : c'est ce qui déclenche le chargement de la salle.
  entered: boolean
  // Obscura fait signe au visiteur depuis la porte.
  sign: boolean
  // La roulette de l'empathie fait visiter le musée : la porte s'efface pendant ce temps.
  busy: boolean
  enter: () => void
  leave: () => void
}

export const useDoor = create<Door>((set) => ({
  open: false,
  entered: false,
  sign: false,
  busy: false,
  enter: () => set({ open: true, entered: true, sign: false }),
  leave: () => set({ open: false }),
}))

// Obscura fait signe quand la visite accroche : trois clics à côté d'un bouton, un bouton martelé,
// ou un souvenir du futur que le chrono a effacé.
export const struggling = (signals: Signals) => signals.missedClicks >= 3 || signals.rageClicks >= 1 || signals.lost >= 1

// Une adresse peut ouvrir la salle (/?salle) ou y apporter un ticket de caisse (/?ticket=2046-1F-7).
export const wanted = (search: string) => {
  const params = new URLSearchParams(search)
  return params.has('salle') || params.has('ticket')
}

// À l'ouverture du musée : les cartes gardées s'appliquent, les capteurs se branchent, la porte guette.
// Renvoie de quoi tout débrancher.
export function watch(win: Window = window, doc: Document = document) {
  applyCards(load().active, doc.documentElement)
  const stop = startSignals(win, doc)
  let beckoned = false
  const look = () => {
    if (beckoned || useDoor.getState().open || !struggling(readSignals())) return
    beckoned = true
    useDoor.setState({ sign: true })
  }
  const unlisten = onSignals(look)
  // Un souvenir effacé ne passe par aucun capteur : on regarde aussi de temps en temps.
  const clock = win.setInterval(look, 4_000)
  // Une adresse qui demande la salle : on attend que le visiteur soit entré dans le musée
  // (son contenu est dans <main>, qui n'existe ni pendant le chargement ni pendant l'intro).
  const knock = win.setInterval(() => {
    if (!wanted(win.location.search) || useDoor.getState().entered) return win.clearInterval(knock)
    if (doc.querySelector('main')) useDoor.getState().enter()
  }, 300)
  return () => {
    stop()
    unlisten()
    win.clearInterval(clock)
    win.clearInterval(knock)
  }
}
