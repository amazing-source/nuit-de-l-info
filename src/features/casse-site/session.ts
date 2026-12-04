import { create } from 'zustand'
import { prefersReducedMotion, useQuality } from '../../lib/quality'
import { useVisit } from '../musee/state'
import { animer, creerEffets, dessiner, eclats, flotter, secouer, type Effets } from './dessin'
import { construire, etatDuCartel, mesurer, type EtatCartel, type Mesure, type Outils, type Style, type Vue } from './niveau'
import { avancer, creerPartie, type Bonus, type Commande, type Evenement, type Partie, type TypeEvenement } from './partie'
import { mention, multiplicateur, nettete, retenir } from './score'
import { sonBonus, sonCasse, sonEffondrement, sonFilet, sonFin, sonFissure, sonLance, sonMur, sonPerdue, sonPose, sonRaquette, sonReforme, sonRetombe } from './sons'

// Le déroulé d'une séance de casse-site, et son lien avec le musée :
// on attend que la page soit posée devant une station, on la relève, on la cache derrière la toile qui la
// redessine à l'identique, on met la scène 3D en pause, on joue, puis la page se reconstruit et on rend la main.
export type Etape = 'ferme' | 'intro' | 'jeu' | 'silence' | 'reconstruction' | 'fin'
export type Resultat = { gagne: boolean; score: number; secondes: number; serieMax: number; reste: number; mention: string; record: number; nouveau: boolean }

type Etat = {
  // Le musée est posé devant une station : on peut ouvrir le jeu.
  pret: boolean
  ouvert: boolean
  etape: Etape
  service: boolean
  score: number
  serie: number
  vies: number
  nettete: number
  pause: boolean
  conseil: string
  // Dit aux lecteurs d'écran, et affiché un instant au centre de l'écran.
  message: string
  resultat: Resultat | null
}

export const useCasse = create<Etat>(() => ({
  pret: false,
  ouvert: false,
  etape: 'ferme',
  service: true,
  score: 0,
  serie: 0,
  vies: 3,
  nettete: 1,
  pause: false,
  conseil: '',
  message: '',
  resultat: null,
}))

export const ANCRE = '#casse-site'
export const CLASSE = 'casse-site-ouvert'
// La page doit être immobile depuis ce temps avant qu'on la relève : les lignes du cartel finissent d'arriver.
export const REPOS = 1300
export const INTRO = 0.6
export const SILENCE = 1.1
export const RETOUR = 1.5
export const RETOUR_VITE = 0.7
export const FONDU = 260
const POSES = 14

export const session = {
  partie: null as Partie | null,
  fx: null as Effets | null,
  commande: { cible: null, axe: 0, lancer: false } as Commande,
  touches: { gauche: false, droite: false },
  mesures: [] as Mesure[],
  styles: [] as Style[],
  vue: { l: 0, h: 0 } as Vue,
  etat: 'lieu' as EtatCartel,
  etape: 'ferme' as Etape,
  chrono: 0,
  // Après la reconstruction : l'écran de fin, ou le retour direct au musée (quand on quitte en cours de partie).
  apres: 'fin' as 'fin' | 'fermer',
  dureeRetour: RETOUR,
  cadreDepart: 1,
  poses: 0,
  parties: 0,
  dernierSon: -1,
  aMisEnPause: false,
  dialog: null as HTMLDialogElement | null,
  relancer: () => {},
}

const adoucir = (t: number) => t * t * (3 - 2 * t)

function changer(etape: Etape) {
  session.etape = etape
  session.chrono = 0
  useCasse.setState({ etape })
}

// --- L'entrée : un bouton, un lien du plan (#casse-site) ou la touche B. Le jeu s'ouvre dès que la page est posée.
let voulu = false
let regarder: (() => void) | null = null

export function demander() {
  const visite = useVisit.getState()
  visite.setPlan(false)
  visite.quitterExamen()
  voulu = true
  regarder?.()
}

// Regarde la page du musée de l'extérieur, trois fois par seconde : est-elle posée devant une station ?
export function surveiller(doc: Pick<Document, 'querySelector'> = document, maintenant: () => number = () => performance.now()) {
  let vue = ''
  let depuis = maintenant()
  regarder = () => {
    const signature = doc.querySelector('main .etape')?.className ?? 'absente'
    if (signature !== vue) {
      vue = signature
      depuis = maintenant()
    }
    const immobile = !['absente', 'en-route', 'en-examen'].some((mot) => signature.includes(mot))
    const pret = immobile && maintenant() - depuis >= REPOS
    const etat = useCasse.getState()
    if (pret !== etat.pret) useCasse.setState({ pret })
    if (pret && voulu && !etat.ouvert) {
      voulu = false
      useCasse.setState({ ouvert: true })
    }
  }
  const id = setInterval(regarder, 300)
  return () => {
    clearInterval(id)
    regarder = null
  }
}

type Cible = { closest?: (selecteur: string) => unknown } | null

export function ecouterEntrees(fenetre: Pick<Window, 'addEventListener' | 'removeEventListener' | 'location'> = window) {
  const surAdresse = () => {
    if (fenetre.location.hash === ANCRE) demander()
  }
  const surTouche = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'b' || event.ctrlKey || event.metaKey || event.altKey) return
    // Pas quand on écrit dans un champ, ni dans une boîte de dialogue.
    if ((event.target as Cible)?.closest?.('input, textarea, select, dialog')) return
    if (useCasse.getState().pret) demander()
  }
  fenetre.addEventListener('hashchange', surAdresse)
  fenetre.addEventListener('keydown', surTouche)
  surAdresse()
  return () => {
    fenetre.removeEventListener('hashchange', surAdresse)
    fenetre.removeEventListener('keydown', surTouche)
  }
}

// --- La partie.
function publier(p: Partie) {
  useCasse.setState({ score: p.score, serie: p.serie, vies: p.vies, nettete: nettete(p.briques), service: p.phase === 'service' })
}

// Reconstruit le niveau à partir du relevé de la page. Renvoie faux s'il n'y a rien à casser.
export function nouvellePartie() {
  const niveau = construire(session.mesures, session.vue, session.etat)
  if (niveau.date < 0) return false
  session.parties++
  session.partie = creerPartie(niveau.briques, niveau.date, niveau.largeur, session.vue.h, {
    ox: niveau.ox,
    calme: prefersReducedMotion,
    delaiRetour: niveau.delaiRetour,
    graine: 2026 + session.parties * 7919,
  })
  session.fx = creerEffets(prefersReducedMotion, session.parties)
  session.commande.lancer = false
  session.apres = 'fin'
  session.dureeRetour = RETOUR
  session.dernierSon = -1
  useCasse.setState({ conseil: niveau.conseil, resultat: null, pause: false, message: '' })
  publier(session.partie)
  return true
}

const BONUS: Record<Bonus, string> = {
  eclats: 'Éclats\u00a0: chaque balle se fend en trois.',
  ancre: 'Ancre\u00a0: elle retiendra une balle.',
  ralenti: 'Pause\u00a0: le temps ralentit.',
}

// Le stockage du navigateur, s'il y en a un : y toucher peut lever une erreur quand il est refusé.
function stockage() {
  try {
    return window.localStorage ?? null
  } catch {
    return null
  }
}

function conclure(p: Partie, gagne: boolean) {
  const resultat = {
    gagne,
    score: p.score,
    secondes: Math.round(p.temps),
    serieMax: p.serieMax,
    reste: nettete(p.briques),
    mention: mention(gagne, p.temps, p.serieMax),
    ...retenir(p.score, stockage()),
  }
  useCasse.setState({ resultat, message: gagne ? 'Tout est oublié.' : 'La mémoire a tenu.' })
}

// Ce que chaque événement de la partie déclenche : un son, des éclats, un tremblement.
const REACTIONS: Record<TypeEvenement, (e: Evenement, p: Partie, fx: Effets) => void> = {
  lance: () => sonLance(),
  mur: () => sonMur(),
  raquette: () => sonRaquette(),
  filet: () => sonFilet(),
  reforme: () => sonReforme(),
  retombe: () => sonRetombe(),
  fissure: (e, _p, fx) => {
    const date = e.brique?.genre === 'date'
    secouer(fx, date ? 6 : 3, 0.25)
    sonFissure(date)
  },
  casse: (e, p, fx) => {
    if (e.brique) eclats(fx, e.brique)
    secouer(fx, Math.min(6, 2 + e.n * 0.2), 0.22)
    const m = multiplicateur(e.n)
    if (p.phase === 'jeu' && m > multiplicateur(e.n - 1)) flotter(fx, e.x, e.y - 14, `×\u202f${m}`)
    // Dans un effondrement, des dizaines de briques tombent à la fois : pas plus d'une note tous les 40 ms.
    if (fx.temps - session.dernierSon < 0.04) return
    session.dernierSon = fx.temps
    sonCasse(e.n, e.brique?.genre === 'bouton')
  },
  effondrement: (e, _p, fx) => {
    if (e.brique) eclats(fx, e.brique, true)
    secouer(fx, 8, 0.5)
    fx.eclair = fx.calme ? 0 : 1
    sonEffondrement()
  },
  bonus: (e) => {
    sonBonus()
    if (e.bonus) useCasse.setState({ message: BONUS[e.bonus] })
  },
  perdue: (_e, _p, fx) => {
    secouer(fx, 7, 0.4)
    sonPerdue()
  },
  gagne: (_e, p) => conclure(p, true),
  perdu: (_e, p) => conclure(p, false),
}

function jouer(p: Partie, fx: Effets, dt: number) {
  const evenements = avancer(p, dt, session.commande)
  session.commande.lancer = false
  if (evenements.length > 0) {
    for (const e of evenements) REACTIONS[e.type](e, p, fx)
    publier(p)
  }
  if (p.phase === 'gagne' || p.phase === 'perdu') changer('silence')
}

// La page se reconstruit : les briques reviennent à leur place dans la page, dans l'ordre de la lecture.
function reconstruire(p: Partie, fx: Effets) {
  const avance = Math.min(1, session.chrono / session.dureeRetour)
  fx.retour = avance
  fx.cadre = session.cadreDepart * (1 - adoucir(avance))
  const poses = Math.floor(avance * POSES)
  if (poses > session.poses) {
    session.poses = poses
    sonPose(poses)
    // La netteté de la page remonte à mesure qu'elle revient.
    const reste = useCasse.getState().resultat?.reste ?? nettete(p.briques)
    useCasse.setState({ nettete: reste + (1 - reste) * avance })
  }
  if (avance < 1) return
  if (session.apres === 'fermer') {
    partir()
    return
  }
  changer('fin')
  sonFin(useCasse.getState().resultat?.gagne ?? false)
  // La partie est rangée : plus de balle ni de bonus sur la page revenue.
  p.balles.length = 0
  p.capsules.length = 0
}

function commencerRetour(fx: Effets) {
  session.cadreDepart = fx.cadre
  session.poses = 0
  fx.retour = 0
  changer('reconstruction')
}

// Un pas de la séance : selon l'étape, la page recule, la partie avance, ou la page se reconstruit.
export function pas(dt: number) {
  const { partie: p, fx } = session
  if (!p || !fx || p.pause) return
  session.chrono += dt
  if (session.etape === 'intro') {
    fx.cadre = adoucir(Math.min(1, session.chrono / INTRO))
    if (session.chrono >= INTRO) changer('jeu')
  } else if (session.etape === 'jeu') jouer(p, fx, dt)
  else if (session.etape === 'silence' && session.chrono >= SILENCE) commencerRetour(fx)
  else if (session.etape === 'reconstruction') reconstruire(p, fx)
  animer(fx, dt)
}

export function basculerPause() {
  const p = session.partie
  if (!p || session.etape !== 'jeu') return
  p.pause = !p.pause
  useCasse.setState({ pause: p.pause })
}

export function rejouer() {
  if (!nouvellePartie()) return
  changer('intro')
  session.relancer()
}

// Quitter : en cours de partie, la page se reconstruit d'abord (vite) ; sinon on rend la main tout de suite.
export function quitter() {
  const { partie: p, fx } = session
  const enCours = session.etape === 'intro' || session.etape === 'jeu' || session.etape === 'silence'
  if (!enCours || !p || !fx) {
    partir()
    return
  }
  p.pause = false
  useCasse.setState({ pause: false })
  session.apres = 'fermer'
  session.dureeRetour = RETOUR_VITE
  commencerRetour(fx)
}

// Rend la page au musée : elle réapparaît sous la toile (qui montre la même chose), et la scène 3D repart.
function restaurer() {
  document.documentElement.classList.remove(CLASSE)
  if (session.aMisEnPause && useQuality.getState().paused) useQuality.getState().togglePaused()
  session.aMisEnPause = false
  if (window.location.hash === ANCRE) window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

export function partir() {
  if (session.etape === 'ferme') return
  changer('ferme')
  restaurer()
  session.dialog?.classList.add('casse-part')
  setTimeout(() => useCasse.setState({ ouvert: false }), FONDU)
}

// Échap, dans une boîte de dialogue : on garde la main pour montrer la page se reconstruire.
export function annuler(event: { preventDefault: () => void }) {
  event.preventDefault()
  quitter()
}

// Le navigateur a fermé la boîte de lui-même (deux Échap de suite) : on rend la main sans attendre.
export function surFermeture() {
  if (session.dialog?.open) return
  changer('ferme')
  restaurer()
  useCasse.setState({ ouvert: false })
}

const TOUCHES: Record<string, 'gauche' | 'droite' | 'lancer' | 'pause'> = {
  ArrowLeft: 'gauche',
  q: 'gauche',
  a: 'gauche',
  ArrowRight: 'droite',
  d: 'droite',
  ' ': 'lancer',
  Enter: 'lancer',
  ArrowUp: 'lancer',
  p: 'pause',
}

type Touche = Pick<KeyboardEvent, 'key' | 'type' | 'repeat' | 'preventDefault'> & { target: unknown }

export function surTouche(event: Touche) {
  const action = TOUCHES[event.key.length === 1 ? event.key.toLowerCase() : event.key]
  if (!action) return
  const appui = event.type === 'keydown'
  if (action === 'gauche' || action === 'droite') {
    event.preventDefault()
    session.touches[action] = appui
    session.commande.axe = Number(session.touches.droite) - Number(session.touches.gauche)
    // Le clavier reprend la main sur la souris.
    session.commande.cible = null
    return
  }
  // Sur un bouton, Espace et Entrée appartiennent au bouton.
  if (!appui || event.repeat || (event.target as { tagName?: string } | null)?.tagName === 'BUTTON') return
  event.preventDefault()
  if (action === 'lancer') session.commande.lancer = true
  else basculerPause()
}

export function surPointeur(event: Pick<PointerEvent, 'clientX' | 'type'>) {
  session.commande.cible = event.clientX - (session.partie?.ox ?? 0)
  if (event.type === 'pointerdown') session.commande.lancer = true
}

// L'onglet passe en arrière-plan : la partie se met en pause toute seule.
export function surAbsence() {
  if (document.hidden && session.partie && !session.partie.pause) basculerPause()
}

export const outilsDuNavigateur = (ctx: CanvasRenderingContext2D): Outils => ({
  style: (el) => getComputedStyle(el),
  plage: () => document.createRange(),
  encre: (texte, police) => {
    ctx.font = police
    const m = ctx.measureText(texte)
    return { monte: m.actualBoundingBoxAscent, descend: m.actualBoundingBoxDescent, haut: m.fontBoundingBoxAscent, bas: m.fontBoundingBoxDescent }
  },
})

// Ouvre le jeu sur la page telle qu'elle est. Renvoie de quoi tout arrêter et tout rendre au musée.
export function monter(dialog: HTMLDialogElement | null, toile: HTMLCanvasElement | null) {
  const ctx = toile?.getContext('2d')
  const vue = { l: window.innerWidth, h: window.innerHeight }
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (dialog && toile && ctx) {
    toile.width = Math.round(vue.l * dpr)
    toile.height = Math.round(vue.h * dpr)
    const releve = mesurer(Array.from(document.querySelectorAll('header, main .etape')), vue, outilsDuNavigateur(ctx))
    Object.assign(session, { vue, mesures: releve.mesures, styles: releve.styles, etat: etatDuCartel(document) })
  }
  if (!dialog || !toile || !ctx || !nouvellePartie()) {
    useCasse.setState({ ouvert: false })
    return () => {}
  }
  session.dialog = dialog
  document.documentElement.classList.add(CLASSE)
  const qualite = useQuality.getState()
  session.aMisEnPause = !qualite.paused
  if (session.aMisEnPause) qualite.togglePaused()
  dialog.showModal()
  toile.focus()
  changer('intro')

  let image = 0
  let avant = performance.now()
  const boucle = (t: number) => {
    const dt = Math.min(0.034, Math.max(0, (t - avant) / 1000))
    avant = t
    pas(dt)
    if (session.partie && session.fx) dessiner(ctx, session.partie, session.fx, session.styles, dpr)
    // À l'écran de fin, plus rien ne bouge : on arrête de dessiner.
    image = session.etape === 'fin' || session.etape === 'ferme' ? 0 : requestAnimationFrame(boucle)
  }
  session.relancer = () => {
    if (image !== 0) return
    avant = performance.now()
    image = requestAnimationFrame(boucle)
  }
  session.relancer()

  window.addEventListener('keydown', surTouche)
  window.addEventListener('keyup', surTouche)
  window.addEventListener('resize', partir)
  document.addEventListener('visibilitychange', surAbsence)
  toile.addEventListener('pointermove', surPointeur)
  toile.addEventListener('pointerdown', surPointeur)
  return () => {
    cancelAnimationFrame(image)
    window.removeEventListener('keydown', surTouche)
    window.removeEventListener('keyup', surTouche)
    window.removeEventListener('resize', partir)
    document.removeEventListener('visibilitychange', surAbsence)
    toile.removeEventListener('pointermove', surPointeur)
    toile.removeEventListener('pointerdown', surPointeur)
    session.etape = 'ferme'
    session.relancer = () => {}
    restaurer()
    if (dialog.open) dialog.close()
  }
}
