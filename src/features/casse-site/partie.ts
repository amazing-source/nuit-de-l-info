import { prng } from '../musee/hasard'
import { contact, murs, reflechir, regler, renvoi, sousPas, type Balle, type Rect } from './physique'
import { multiplicateur, points } from './score'

// Les règles du casse-site. L'idée vient du musée : un souvenir tient par sa date.
// - Chaque mot de la page est une brique. Tant que la date tient, un mot cassé finit par revenir.
// - La date est la pièce maîtresse : elle encaisse plusieurs coups, et à chaque coup elle rappelle des mots.
// - Quand elle cède, plus rien ne retient le reste : toute la page s'effondre en chaîne.
// - Les boutons résistent (deux coups) et lâchent un bonus quand ils cassent.
// - Une série, ce sont des briques cassées coup sur coup (moins de trois secondes entre deux). À partir de × 3,
//   l'oubli s'emballe : les balles traversent les mots au lieu de rebondir dessus.
// Tout est ici en fonctions simples, sans navigateur : `avancer` fait vivre la partie d'un pas de temps.
export type Genre = 'mot' | 'bouton' | 'point' | 'date'
export type Bonus = 'eclats' | 'ancre' | 'ralenti'

export type Brique = Rect & {
  genre: Genre
  texte: string
  style: number
  // De combien son texte monte au-dessus de la ligne de base, à la taille de la page.
  monte: number
  // Sa place dans la vraie page : c'est là qu'elle revient quand le site se reconstruit.
  px: number
  py: number
  pl: number
  ph: number
  pv: number
  pvMax: number
  vivante: boolean
  // Secondes avant de se reformer (0 : ne reviendra pas), puis avant de tomber pendant l'effondrement.
  retour: number
  chute: number
  // Secondes écoulées depuis son dernier choc ou son retour : le dessin s'en sert pour la faire rebondir.
  pop: number
  bonus: Bonus | null
}

// `choc` : secondes depuis son dernier rebond.
export type BalleDeJeu = Balle & { choc: number }
export type Capsule = { x: number; y: number; genre: Bonus }
export type Phase = 'service' | 'jeu' | 'cascade' | 'gagne' | 'perdu'
export type Commande = { cible: number | null; axe: number; lancer: boolean }

export type TypeEvenement =
  | 'lance'
  | 'mur'
  | 'raquette'
  | 'fissure'
  | 'casse'
  | 'reforme'
  | 'retombe'
  | 'bonus'
  | 'filet'
  | 'perdue'
  | 'effondrement'
  | 'gagne'
  | 'perdu'
export type Evenement = { type: TypeEvenement; x: number; y: number; n: number; brique?: Brique; bonus?: Bonus }

export type Partie = {
  // Le terrain : sa largeur, sa hauteur, et son décalage depuis le bord gauche de l'écran (il est centré).
  l: number
  h: number
  ox: number
  // Le bas du terrain : en dessous, la balle est perdue.
  bas: number
  briques: Brique[]
  date: number
  raquette: { x: number; y: number; l: number; h: number; ecrase: number }
  balles: BalleDeJeu[]
  capsules: Capsule[]
  vies: number
  score: number
  serie: number
  // Secondes qu'il reste pour casser une autre brique avant que la série retombe.
  tenue: number
  serieMax: number
  cassees: number
  phase: Phase
  // Le gel : la simulation s'arrête un court instant sur un choc, pour qu'on le sente.
  gel: number
  temps: number
  filet: boolean
  ralenti: number
  vitesse: number
  delaiRetour: number
  calme: boolean
  pause: boolean
  hasard: () => number
  evenements: Evenement[]
}

export const GEL = 0.08
export const VIES = 3
export const BALLES_MAX = 6
export const RAPPEL = 3
export const DUREE_RALENTI = 6
// Une série tient tant qu'on casse une brique toutes les trois secondes.
export const TENUE = 3
// Le multiplicateur à partir duquel les balles traversent les mots au lieu de rebondir dessus.
export const EMBALLEMENT = 3
export const emballe = (p: Pick<Partie, 'serie'>) => multiplicateur(p.serie) >= EMBALLEMENT
const RALENTI = 0.55
const CHUTE_CAPSULE = 190
const VITESSE_ONDE = 900

export type Options = { calme?: boolean; delaiRetour?: number; graine?: number; ox?: number }

export function creerPartie(briques: Brique[], date: number, l: number, h: number, options: Options = {}): Partie {
  const calme = options.calme ?? false
  const p: Partie = {
    l,
    h,
    ox: options.ox ?? 0,
    bas: h - 48,
    briques,
    date,
    raquette: { x: l / 2, y: h - 78, l: Math.max(84, Math.min(170, l * 0.16)), h: 14, ecrase: 1 },
    balles: [],
    capsules: [],
    vies: VIES,
    score: 0,
    serie: 0,
    tenue: 0,
    serieMax: 0,
    cassees: 0,
    phase: 'service',
    gel: 0,
    temps: 0,
    filet: false,
    ralenti: 0,
    // En mode calme (moins d'animations demandé), la balle va nettement moins vite.
    vitesse: (0.55 * h + 0.12 * l + 60) * (calme ? 0.7 : 1),
    delaiRetour: options.delaiRetour ?? 9,
    calme,
    pause: false,
    hasard: prng(options.graine ?? 2026),
    evenements: [],
  }
  servir(p)
  return p
}

// Une balle neuve, posée sur la raquette.
function servir(p: Partie) {
  const r = p.l < 600 ? 4.5 : 5.5
  p.balles = [{ x: p.raquette.x, y: p.raquette.y - r, vx: 0, vy: 0, r, choc: 1 }]
  p.phase = 'service'
  p.serie = 0
  p.ralenti = 0
}

function noter(p: Partie, type: TypeEvenement, x: number, y: number, n = 0, brique?: Brique, bonus?: Bonus) {
  p.evenements.push({ type, x, y, n, brique, bonus })
}

const centre = (r: Rect) => ({ x: r.x + r.l / 2, y: r.y + r.h / 2 })

// Fait vivre la partie pendant `dt` secondes et renvoie ce qui s'est passé (le même tableau, vidé à chaque appel).
export function avancer(p: Partie, dt: number, cmd: Commande): Evenement[] {
  const ev = p.evenements
  ev.length = 0
  if (p.pause || p.phase === 'gagne' || p.phase === 'perdu') return ev
  for (const br of p.briques) br.pop += dt
  if (p.gel > 0) {
    p.gel -= dt
    return ev
  }
  deplacerRaquette(p, dt, cmd)
  if (p.phase === 'cascade') effondrer(p, dt)
  else if (p.phase === 'service') engager(p, cmd)
  else jouer(p, dt)
  return ev
}

function deplacerRaquette(p: Partie, dt: number, cmd: Commande) {
  const r = p.raquette
  if (cmd.cible === null) r.x += cmd.axe * Math.max(520, p.l * 0.85) * dt
  else r.x = cmd.cible
  r.x = Math.max(r.l / 2, Math.min(p.l - r.l / 2, r.x))
  r.ecrase += dt
}

// La balle attend sur la raquette, jusqu'au lancer : un départ légèrement de biais, jamais deux fois le même.
function engager(p: Partie, cmd: Commande) {
  const b = p.balles[0]
  b.x = p.raquette.x
  b.y = p.raquette.y - b.r
  if (!cmd.lancer) return
  const angle = (p.hasard() - 0.5) * 0.9
  b.vx = Math.sin(angle) * p.vitesse
  b.vy = -Math.cos(angle) * p.vitesse
  b.choc = 0
  p.phase = 'jeu'
  noter(p, 'lance', b.x, b.y)
}

function jouer(p: Partie, dt: number) {
  p.temps += dt
  const lent = p.ralenti > 0 ? RALENTI : 1
  p.ralenti = Math.max(0, p.ralenti - dt)
  p.tenue -= dt
  if (p.serie > 0 && p.tenue <= 0) {
    p.serie = 0
    noter(p, 'retombe', p.raquette.x, p.raquette.y)
  }
  reformer(p, dt)
  tomberCapsules(p, dt * lent)
  // Une balle qui fait céder la date vide `p.balles` (l'effondrement) : les suivantes ne volent plus.
  for (let i = p.balles.length - 1; i >= 0 && p.phase === 'jeu'; i--) {
    if (!voler(p, p.balles[i], dt * lent)) p.balles.splice(i, 1)
  }
  if (p.balles.length === 0 && p.phase === 'jeu') perdreBalle(p)
}

const zone: Rect = { x: 0, y: 0, l: 0, h: 0 }

// Fait avancer une balle par petits pas. Renvoie faux si elle est tombée.
function voler(p: Partie, b: BalleDeJeu, dt: number) {
  const n = sousPas(p.vitesse, dt, b.r)
  const pas = dt / n
  const r = p.raquette
  b.choc += dt
  for (let k = 0; k < n && p.gel <= 0 && p.phase === 'jeu'; k++) {
    b.x += b.vx * pas
    b.y += b.vy * pas
    if (murs(b, p.l)) rebond(p, b, 'mur')
    zone.x = r.x - r.l / 2
    zone.y = r.y
    zone.l = r.l
    zone.h = r.h
    if (b.vy > 0 && contact(b, zone)) {
      renvoi(b, r.x, r.l, p.vitesse)
      b.y = r.y - b.r
      r.ecrase = 0
      rebond(p, b, 'raquette')
    }
    if (p.filet && b.vy > 0 && b.y + b.r >= p.bas) {
      // L'ancre retient la balle, une seule fois.
      p.filet = false
      b.y = p.bas - b.r
      b.vy = -Math.abs(b.vy)
      rebond(p, b, 'filet')
    }
    if (b.y - b.r > p.bas) return false
    frapper(p, b)
  }
  return true
}

function rebond(p: Partie, b: BalleDeJeu, type: TypeEvenement) {
  b.choc = 0
  noter(p, type, b.x, b.y)
}

// La première brique debout que la balle touche prend le coup.
function frapper(p: Partie, b: BalleDeJeu) {
  for (const br of p.briques) {
    if (!br.vivante) continue
    const c = contact(b, br)
    if (!c) continue
    // L'oubli emballé traverse les mots et les points ; la date et les boutons arrêtent toujours la balle.
    const traverse = emballe(p) && br.pv === 1 && (br.genre === 'mot' || br.genre === 'point')
    if (!traverse) {
      reflechir(b, c)
      regler(b, p.vitesse)
      b.choc = 0
    }
    encaisser(p, br, traverse)
    return
  }
}

function encaisser(p: Partie, br: Brique, traverse: boolean) {
  const { x, y } = centre(br)
  br.pv--
  br.pop = 0
  if (br.pv > 0) {
    p.gel = p.calme ? 0 : GEL / 2
    noter(p, 'fissure', x, y, br.pv, br)
    // La date se défend : chaque coup qu'elle prend rappelle des mots déjà cassés, et la balle s'emballe un peu.
    if (br.genre === 'date') {
      rappeler(p, RAPPEL)
      p.vitesse *= 1.03
    }
    return
  }
  br.vivante = false
  p.serie++
  p.tenue = TENUE
  p.serieMax = Math.max(p.serieMax, p.serie)
  p.cassees++
  p.score += points(br.genre, p.serie)
  // Le gel est plus court quand la balle traverse : elle garde son élan.
  p.gel = p.calme ? 0 : GEL / (traverse ? 4 : 1)
  if (br.genre === 'date') {
    effondrement(p, br)
    return
  }
  // Tant que la date tient, un mot cassé reviendra.
  if (br.genre === 'mot' && p.briques[p.date]?.vivante) br.retour = p.delaiRetour
  if (br.bonus) p.capsules.push({ x, y, genre: br.bonus })
  noter(p, 'casse', x, y, p.serie, br)
}

// Les mots cassés reviennent quand leur délai est écoulé, mais jamais sur une balle : elle y resterait enfermée.
function reformer(p: Partie, dt: number) {
  for (const br of p.briques) {
    if (br.retour <= 0) continue
    br.retour -= dt
    if (br.retour > 0) continue
    if (p.balles.some((b) => contact({ ...b, r: b.r + 6 }, br))) {
      br.retour = 0.25
      continue
    }
    br.retour = 0
    br.vivante = true
    br.pv = br.pvMax
    br.pop = 0
    const { x, y } = centre(br)
    noter(p, 'reforme', x, y, 0, br)
  }
}

// La date rappelle à elle les mots cassés les plus proches : ils reviennent tout de suite, l'un après l'autre.
function rappeler(p: Partie, combien: number) {
  const date = centre(p.briques[p.date])
  const loin = (br: Brique) => Math.hypot(br.x + br.l / 2 - date.x, br.y + br.h / 2 - date.y)
  p.briques
    .filter((br) => br.retour > 0.4)
    .sort((a, b) => loin(a) - loin(b))
    .slice(0, combien)
    .forEach((br, i) => {
      br.retour = 0.15 + i * 0.1
    })
}

// La date a cédé : plus rien ne reviendra, et tout ce qui tient encore tombe en chaîne, du plus proche au plus lointain.
function effondrement(p: Partie, date: Brique) {
  const { x, y } = centre(date)
  p.phase = 'cascade'
  p.gel = p.calme ? 0 : GEL * 3
  p.balles.length = 0
  p.capsules.length = 0
  for (const br of p.briques) {
    br.retour = 0
    if (br.vivante) br.chute = 0.3 + Math.hypot(br.x + br.l / 2 - x, br.y + br.h / 2 - y) / VITESSE_ONDE
  }
  noter(p, 'effondrement', x, y, p.serie, date)
}

function effondrer(p: Partie, dt: number) {
  let debout = 0
  for (const br of p.briques) {
    if (!br.vivante) continue
    br.chute -= dt
    if (br.chute > 0) {
      debout++
      continue
    }
    br.vivante = false
    // La série continue de grimper pour la note de chaque brique, sans compter dans le record.
    p.serie++
    p.cassees++
    p.score += 5
    const { x, y } = centre(br)
    noter(p, 'casse', x, y, p.serie, br)
  }
  if (debout > 0) return
  p.phase = 'gagne'
  noter(p, 'gagne', p.l / 2, p.h / 2, p.score)
}

function tomberCapsules(p: Partie, dt: number) {
  const r = p.raquette
  for (let i = p.capsules.length - 1; i >= 0; i--) {
    const c = p.capsules[i]
    c.y += CHUTE_CAPSULE * dt
    const attrapee = c.y >= r.y - 10 && c.y <= r.y + r.h + 10 && Math.abs(c.x - r.x) <= r.l / 2 + 16
    if (attrapee) appliquer(p, c)
    if (attrapee || c.y > p.bas + 24) p.capsules.splice(i, 1)
  }
}

// Les bonus viennent du musée : l'ancre retient une balle, le temps ralentit comme sur « Pause »,
// et un souvenir examiné de près vole en éclats (chaque balle se fend en trois).
function appliquer(p: Partie, c: Capsule) {
  if (c.genre === 'ancre') p.filet = true
  else if (c.genre === 'ralenti') p.ralenti = DUREE_RALENTI
  else eclater(p)
  p.score += 25
  noter(p, 'bonus', c.x, c.y, 0, undefined, c.genre)
}

function eclater(p: Partie) {
  for (const b of [...p.balles]) {
    for (const angle of [-0.45, 0.45]) {
      if (p.balles.length >= BALLES_MAX) return
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const eclat = { ...b, vx: b.vx * cos - b.vy * sin, vy: b.vx * sin + b.vy * cos, choc: 0 }
      regler(eclat, p.vitesse)
      p.balles.push(eclat)
    }
  }
}

function perdreBalle(p: Partie) {
  p.vies--
  p.serie = 0
  noter(p, 'perdue', p.raquette.x, p.bas, p.vies)
  if (p.vies > 0) {
    servir(p)
    return
  }
  p.phase = 'perdu'
  noter(p, 'perdu', p.l / 2, p.h / 2, p.score)
}
