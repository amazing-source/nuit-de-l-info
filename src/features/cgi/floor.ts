import { flushSync } from 'react-dom'
import { create } from 'zustand'
import type { CardId } from './ids'
import { still, useWheel } from './roulette'
import { useGame } from './store'
import { ticketLink } from './ticket'

// Ce que fait la salle en dehors du jeu lui-même : s'ouvrir, mener à une de ses parties, tenir la caisse.

type Spot = { focus: (options?: FocusOptions) => void; scrollIntoView: (options?: ScrollIntoViewOptions) => void }
type Finder = { querySelector: (selector: string) => Spot | null }
type Dialog = Finder & Pick<HTMLDialogElement, 'open' | 'showModal' | 'close' | 'focus'>

// La salle est une boîte de dialogue native, comme le plan du musée : le navigateur y garde le focus,
// Échap la ferme, et le musée derrière ne reçoit plus ni clic ni touche.
export function sync(dialog: Dialog | null, open: boolean, page: Finder = document) {
  if (!dialog) return
  if (open && !dialog.open) {
    dialog.showModal()
    // Au retour de la roulette de l'empathie, la salle se rouvre sur la question qui attend sa réponse.
    // Sinon, la salle elle-même prend le focus : un lecteur d'écran annonce son titre,
    // et la première touche Tab tombe sur le lien d'évitement.
    const question = useWheel.getState().stage === 'question' ? dialog.querySelector('.cgi-question') : null
    if (question) {
      question.scrollIntoView({ block: 'center' })
      question.focus({ preventScroll: true })
    } else {
      dialog.focus()
    }
    useGame.getState().arrive()
  }
  if (!open && dialog.open) {
    dialog.close()
    useDrawer.setState({ open: null })
    // La roulette de l'empathie vient de fermer la salle : le focus va au bouton qui l'arrête.
    page.querySelector('.cgi-bandeau button')?.focus()
  }
}

// Les parties de la salle, dans l'ordre : ce sont aussi ses liens d'accès rapide.
export const SECTIONS: [string, string][] = [
  ['cgi-donne', 'La donne'],
  ['cgi-jeu', 'Votre jeu'],
  ['cgi-roulette', 'La roulette de l’empathie'],
  ['cgi-table', 'Cartes sur table'],
  ['cgi-caisse', 'La caisse'],
]

type Section = { scrollIntoView: (options: ScrollIntoViewOptions) => void; querySelector: (selector: string) => { focus: (options?: FocusOptions) => void } | null }
type Page = { getElementById: (id: string) => Section | null; querySelector: (selector: string) => { focus: () => void } | null }

// Deux parties s'ouvrent en tiroir par-dessus la table : Cartes sur table et La caisse.
export const DRAWERS = ['cgi-table', 'cgi-caisse'] as const
export type Drawer = (typeof DRAWERS)[number]
const isDrawer = (id: string): id is Drawer => (DRAWERS as readonly string[]).includes(id)

export const useDrawer = create<{ open: Drawer | null }>(() => ({ open: null }))

// Un lien d'accès rapide mène à sa partie ET y porte le focus : la touche Tab repart de là.
// Un tiroir s'ouvre d'abord (tout de suite, pour que son titre puisse recevoir le focus) ; aller ailleurs le referme.
export function goTo(id: string, page: Page = document) {
  flushSync(() => useDrawer.setState({ open: isDrawer(id) ? id : null }))
  const section = page.getElementById(id)
  section?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' })
  section?.querySelector('h2')?.focus({ preventScroll: true })
}

// Refermer un tiroir rend le focus au lien qui l'avait ouvert.
export function closeDrawer(page: Page = document) {
  const open = useDrawer.getState().open
  if (!open) return
  flushSync(() => useDrawer.setState({ open: null }))
  page.querySelector(`.cgi-nav a[href="#${open}"]`)?.focus()
}

// Échap referme d'abord le tiroir ouvert ; sans tiroir, il ferme la salle, comme toute boîte de dialogue.
// On le prend dès l'appui sur la touche : Chrome ne laisse pas toujours retenir la fermeture (événement « cancel »)
// quand la page n'a pas reçu de geste du visiteur depuis l'ouverture.
export function escape(event: { key: string; preventDefault: () => void }) {
  if (event.key !== 'Escape' || !useDrawer.getState().open) return
  event.preventDefault()
  closeDrawer()
}

export function cancel(event: { preventDefault: () => void }) {
  if (!useDrawer.getState().open) return
  event.preventDefault()
  closeDrawer()
}

export const jump = (id: string) => (event: { preventDefault: () => void }) => {
  event.preventDefault()
  goTo(id)
}

// --- La caisse : le champ du code et ce qu'on répond au visiteur. ---
export type Notice = { error: boolean; text: string }

type Desk = {
  code: string
  notice: Notice | null
  copied: Notice | null
  type: (code: string) => void
  submit: () => void
  copy: (active: readonly CardId[], win?: Window) => Promise<void>
}

export const useDesk = create<Desk>((set, get) => ({
  code: '',
  notice: null,
  copied: null,
  type: (code) => set({ code, notice: null }),
  submit: () => {
    const cashed = useGame.getState().cash(get().code)
    if (cashed === 'invalid') {
      set({ notice: { error: true, text: 'Ce code n’est pas un ticket valide. Un ticket ressemble à 2046-1F-7 : vérifiez chaque caractère, puis réessayez.' } })
    } else {
      set({ code: '', notice: { error: false, text: cashed === 'billet' ? 'Billet d’entrée reconnu : 46 jetons pour vous.' : 'Ticket encaissé : vos cartes sont en jeu.' } })
    }
  },
  copy: async (active, win = window) => {
    try {
      await win.navigator.clipboard.writeText(ticketLink(active, win.location.href))
      set({ copied: { error: false, text: 'Lien copié. Ouvrez-le sur un autre appareil : le musée s’y réglera tout seul.' } })
    } catch {
      set({ copied: { error: true, text: 'La copie a été refusée par le navigateur. Recopiez le code du ticket à la main.' } })
    }
  },
}))

// Un nombre écrit à la française : une virgule, et au plus deux décimales.
export const french = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',')

// Ce qu'Obscura a appris d'une carte, avec son signe : +0,6, −1,2, ou 0.
export const signed = (value: number) => (value > 0 ? `+${french(value)}` : value < 0 ? `−${french(-value)}` : '0')

// Une cote en pour cent, avec l'espace insécable qu'il faut avant le signe.
export const percent = (p: number) => `${Math.round(p * 100)}\u00a0%`

// La même, pour la largeur d'une jauge.
export const share = (p: number) => `${Math.round(p * 100)}%`
