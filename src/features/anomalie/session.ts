import { create } from 'zustand'
import { useQuality } from '../../lib/quality'
import { sonBonus, sonCasse, sonFin, sonLance, sonMur, sonPerdue, sonPose, sonRaquette } from '../casse-site/sons'
import { PIECES } from '../musee/data/pieces'
import { useVisit } from '../musee/state'
import { dessiner, police } from './dessin'
import { construireNiveau } from './niveau'
import { avancer, creerPartie, type Commande, type Evenement, type Partie, type Phase, type Pouvoir } from './partie'
import { etiquette, memoiresDe, PERIODES, type Memoire } from './periodes'

// La partie dans la page : la boîte de dialogue, la toile, le clavier, la souris et le doigt, les sons.
// Le musée se met en pause pendant le jeu et reprend à la sortie ; le focus revient où il était.
export const ANCRE = '#anomalie-2046'

export type Ecran = 'accueil' | 'jeu' | 'fin'
export type EtatAnomalie = {
  ouvert: boolean
  ecran: Ecran
  phase: Phase
  pause: boolean
  score: number
  vies: number
  etape: number
  temps: number
  charge: number
  serieMax: number
  liberes: Memoire[]
  manques: Memoire[]
  annonce: string
}

const DEPART: Omit<EtatAnomalie, 'ouvert'> = {
  ecran: 'accueil',
  phase: 'service',
  pause: false,
  score: 0,
  vies: 3,
  etape: 0,
  temps: PERIODES[0].duree,
  charge: 0,
  serieMax: 0,
  liberes: [],
  manques: [],
  annonce: '',
}

export const useAnomalie = create<EtatAnomalie>(() => ({ ouvert: false, ...DEPART }))

export const NOMS: Record<Pouvoir, string> = { multi: 'Multiballe', large: 'Plateforme élargie', lent: 'Ralenti', traverse: 'Sphère qui traverse' }

type Toile = Pick<HTMLCanvasElement, 'width' | 'height' | 'clientWidth' | 'clientHeight' | 'getContext' | 'getBoundingClientRect' | 'addEventListener' | 'removeEventListener'>
type Fenetre = Pick<Window, 'addEventListener' | 'removeEventListener' | 'requestAnimationFrame' | 'cancelAnimationFrame' | 'matchMedia' | 'devicePixelRatio'>
type Touche = Pick<KeyboardEvent, 'key' | 'repeat' | 'preventDefault'>

export const session = {
  partie: null as Partie | null,
  commande: { cible: null, axe: 0, lancer: false, rappel: false } as Commande,
  gauche: false,
  droite: false,
  ctx: null as CanvasRenderingContext2D | null,
  toile: null as Toile | null,
  l: 0,
  h: 0,
  temps: 0,
  reduit: false,
}

export function ouvrir() {
  if (useAnomalie.getState().ouvert) return
  useVisit.getState().setPlan(false)
  useAnomalie.setState({ ouvert: true, ...DEPART })
}

// La largeur d'un texte sur la vraie toile ; sans toile, une estimation.
function mesurer(texte: string, taille: number, gras: boolean) {
  const ctx = session.ctx
  if (!ctx) return texte.length * taille * 0.55
  ctx.font = police(taille, gras)
  return ctx.measureText(texte).width
}

const fabrique = (etape: number) => ({ niveau: construireNiveau(memoiresDe(PERIODES[etape], PIECES), session.l, mesurer), duree: PERIODES[etape].duree })

function nouvellePartie() {
  session.partie = creerPartie(session.l, session.h, PERIODES.length, fabrique)
  session.commande = { cible: null, axe: 0, lancer: false, rappel: false }
  session.gauche = false
  session.droite = false
}

// « Lancer le rail » : une partie neuve, de 2006.
export function commencer() {
  nouvellePartie()
  useAnomalie.setState({ ...DEPART, ouvert: true, ecran: 'jeu' })
}

export function monter(dialog: Pick<HTMLDialogElement, 'open' | 'showModal' | 'close'>, toile: Toile, fenetre: Fenetre = window, doc: Pick<Document, 'activeElement'> = document) {
  const retour = doc.activeElement as { focus?: () => void } | null
  const qualite = useQuality.getState()
  const aMisEnPause = !qualite.paused
  if (aMisEnPause) qualite.togglePaused()
  session.reduit = fenetre.matchMedia('(prefers-reduced-motion: reduce)').matches
  session.toile = toile
  session.ctx = toile.getContext('2d')
  // La boîte s'ouvre d'abord : fermée, la toile n'a pas encore de taille.
  if (!dialog.open) dialog.showModal()
  dimensionner(fenetre)
  // Derrière l'accueil, la première étape attend déjà, corrompue.
  nouvellePartie()

  const touche = (e: KeyboardEvent) => surTouche(e)
  const relache = (e: KeyboardEvent) => surRelache(e)
  const bouge = (e: PointerEvent) => viser(e.clientX)
  const appui = (e: PointerEvent) => {
    viser(e.clientX)
    session.commande.lancer = true
  }
  const taille = () => dimensionner(fenetre)
  fenetre.addEventListener('keydown', touche)
  fenetre.addEventListener('keyup', relache)
  fenetre.addEventListener('resize', taille)
  toile.addEventListener('pointermove', bouge)
  toile.addEventListener('pointerdown', appui)

  let image = 0
  let avant = -1
  const boucle = (t: number) => {
    const dt = avant < 0 ? 0 : Math.min(0.034, Math.max(0, (t - avant) / 1000))
    avant = t
    pas(dt)
    image = fenetre.requestAnimationFrame(boucle)
  }
  image = fenetre.requestAnimationFrame(boucle)

  return () => {
    fenetre.cancelAnimationFrame(image)
    fenetre.removeEventListener('keydown', touche)
    fenetre.removeEventListener('keyup', relache)
    fenetre.removeEventListener('resize', taille)
    toile.removeEventListener('pointermove', bouge)
    toile.removeEventListener('pointerdown', appui)
    if (aMisEnPause && useQuality.getState().paused) useQuality.getState().togglePaused()
    session.partie = null
    session.ctx = null
    session.toile = null
    if (dialog.open) dialog.close()
    retour?.focus?.()
  }
}

// La toile prend la taille de son cadre (deux pixels par point au plus). Si elle change en pleine partie,
// l'étape est reposée à la nouvelle taille : les souvenirs déjà libérés le restent.
export function dimensionner(fenetre: Pick<Window, 'devicePixelRatio'>) {
  const toile = session.toile
  if (!toile) return
  const l = Math.max(1, toile.clientWidth)
  const h = Math.max(1, toile.clientHeight)
  const dpr = Math.min(2, fenetre.devicePixelRatio || 1)
  toile.width = Math.round(l * dpr)
  toile.height = Math.round(h * dpr)
  session.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  const change = l !== session.l || h !== session.h
  session.l = l
  session.h = h
  if (change && session.partie) reposer(session.partie)
}

function reposer(p: Partie) {
  const liberes = new Set(p.niveau.cartels.filter((c) => c.libere).map((c) => c.memoire.id))
  const { niveau } = fabrique(p.etape)
  niveau.cartels.forEach((c, i) => {
    if (!liberes.has(c.memoire.id)) return
    c.libere = true
    c.restantes = 0
    for (const br of niveau.briques) if (br.cartel === i) br.vivante = false
  })
  p.niveau = niveau
  p.l = session.l
  p.h = session.h
  p.raquette.y = session.h - 34
  p.raquette.x = Math.max(p.raquette.l / 2, Math.min(session.l - p.raquette.l / 2, p.raquette.x))
  for (const b of p.balles) {
    b.x = Math.max(b.r, Math.min(session.l - b.r, b.x))
    b.y = Math.min(b.y, session.h - 60)
  }
}

function viser(clientX: number) {
  const rect = session.toile?.getBoundingClientRect()
  if (!rect) return
  session.commande.cible = clientX - rect.left
}

function majAxe() {
  session.commande.axe = (session.droite ? 1 : 0) - (session.gauche ? 1 : 0)
  if (session.commande.axe !== 0) session.commande.cible = null
}

export function surTouche(e: Touche) {
  const etat = useAnomalie.getState()
  if (!etat.ouvert) return
  if (e.key === 'Escape') {
    e.preventDefault()
    quitter()
    return
  }
  if (etat.ecran !== 'jeu') return
  switch (e.key) {
    case 'ArrowLeft':
      session.gauche = true
      break
    case 'ArrowRight':
      session.droite = true
      break
    // Espace lance la sphère, toujours, même quand le bouton Pause a le focus (la correction d'Omar).
    case ' ':
      if (!e.repeat) session.commande.lancer = true
      break
    case 'p':
    case 'P':
      if (!e.repeat) basculerPause()
      break
    case 'r':
    case 'R':
      session.commande.rappel = true
      break
    default:
      return
  }
  e.preventDefault()
  majAxe()
}

export function surRelache(e: Touche) {
  if (e.key === 'ArrowLeft') session.gauche = false
  else if (e.key === 'ArrowRight') session.droite = false
  else {
    // Un bouton activé à l'Espace se déclenche au relâchement : on l'en empêche pendant la partie.
    if (e.key === ' ' && useAnomalie.getState().ouvert) e.preventDefault()
    return
  }
  majAxe()
}

// Une image : la partie avance (seulement une fois le rail lancé), puis on la dessine.
export function pas(dt: number) {
  session.temps += dt
  const p = session.partie
  if (!p) return
  if (useAnomalie.getState().ecran === 'jeu') {
    const evenements = avancer(p, dt, session.commande)
    session.commande.lancer = false
    session.commande.rappel = false
    for (const e of evenements) reagir(e)
    synchroniser(p)
  }
  if (session.ctx) dessiner(session.ctx, p, session.temps, session.reduit)
}

function annoncer(annonce: string) {
  useAnomalie.setState({ annonce })
}

function reagir(e: Evenement) {
  switch (e.type) {
    case 'casse':
      sonCasse(e.n, false)
      break
    case 'raquette':
      sonRaquette()
      break
    case 'mur':
      sonMur()
      break
    case 'lance':
    case 'rappel':
      sonLance()
      break
    case 'pouvoir':
      sonBonus()
      annoncer(`${NOMS[e.pouvoir ?? 'multi']} !`)
      break
    case 'libere':
      sonPose(e.n)
      if (e.memoire) annoncer(`Souvenir libéré : ${etiquette(e.memoire)}, ${e.memoire.titre}.`)
      break
    case 'perdue':
      sonPerdue()
      break
    case 'etape': {
      const partie = session.partie
      const suite = partie && partie.etape + 1 < partie.total ? PERIODES[partie.etape + 1] : undefined
      annoncer(suite ? `Le rail avance : ${suite.debut}–${suite.fin}, ${suite.nom}` : 'Le rail arrive en 2046.')
      break
    }
    case 'gagne':
    case 'perdu':
      sonFin(e.type === 'gagne')
      useAnomalie.setState({ ecran: 'fin' })
      break
  }
}

// Le bandeau du haut suit la partie ; on ne réveille React que si quelque chose a changé.
function synchroniser(p: Partie) {
  const etat = useAnomalie.getState()
  const neuf = {
    phase: p.phase,
    pause: p.pause,
    score: p.score,
    vies: p.vies,
    etape: p.etape,
    temps: Math.max(0, Math.ceil(p.temps)),
    charge: p.charge,
    serieMax: p.serieMax,
  }
  const cles = Object.keys(neuf) as (keyof typeof neuf)[]
  if (cles.some((k) => etat[k] !== neuf[k]) || etat.liberes.length !== p.liberes.length || etat.manques.length !== p.manques.length) {
    useAnomalie.setState({ ...neuf, liberes: [...p.liberes], manques: [...p.manques] })
  }
}

export function basculerPause() {
  const p = session.partie
  if (!p || useAnomalie.getState().ecran !== 'jeu') return
  p.pause = !p.pause
  useAnomalie.setState({ pause: p.pause })
}

export function quitter() {
  if (!useAnomalie.getState().ouvert) return
  useAnomalie.setState({ ouvert: false })
  const w = globalThis.window as Window | undefined
  if (w?.location?.hash === ANCRE) w.history?.replaceState(null, '', w.location.pathname + w.location.search)
}

// Le lien du plan (#anomalie-2046) ouvre le jeu, une fois le visiteur entré dans le musée.
export function ecouterEntrees(
  fenetre: Pick<Window, 'addEventListener' | 'removeEventListener' | 'location' | 'setTimeout' | 'clearTimeout'> = window,
  doc: Pick<Document, 'querySelector'> = document,
) {
  let attente = 0
  const surAdresse = () => {
    if (fenetre.location.hash !== ANCRE) return
    if (doc.querySelector('main')) ouvrir()
    else attente = fenetre.setTimeout(surAdresse, 300)
  }
  fenetre.addEventListener('hashchange', surAdresse)
  surAdresse()
  return () => {
    fenetre.removeEventListener('hashchange', surAdresse)
    fenetre.clearTimeout(attente)
  }
}
