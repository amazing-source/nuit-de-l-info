import { contact, murs, reflechir, regler, renvoi, sousPas, type Balle } from '../casse-site/physique'
import { multiplicateur } from '../casse-site/score'
import type { Brique, Cartel, Niveau } from './niveau'
import type { Memoire } from './periodes'

// Les règles d'ANOMALIE 2046, reprises du jeu de Marie. Des fonctions simples, sans navigateur.
// - Chaque brique cassée rend lisible un morceau de cartel. Un souvenir est libéré aux quatre cinquièmes :
//   le reste de son texte se répare tout seul.
// - Une étape finit quand tous ses souvenirs sont libérés (bonus de temps) ou quand son chrono tombe à zéro.
// - Toutes les quatre briques, une capsule tombe : multiballe, plateforme élargie, ralenti, balle qui traverse.
// - Six fragments chargent le rappel temporel (R) : toutes les sphères reviennent au-dessus du dispositif.
export type Phase = 'service' | 'jeu' | 'transition' | 'gagne' | 'perdu'
export type Pouvoir = 'multi' | 'large' | 'lent' | 'traverse'

export const POUVOIRS: readonly Pouvoir[] = ['multi', 'large', 'lent', 'traverse']
export const DUREE_POUVOIR = 10
export const TOUTES_LES = 4
export const CHARGE_RAPPEL = 6
export const SEUIL_LIBERE = 0.8
export const VIES = 3
export const TRANSITION = 1.8
// Une série tient tant qu'on casse une brique toutes les trois secondes.
export const TENUE = 3
export const VITESSE_RAQUETTE = 900
export const CHUTE_CAPSULE = 150
export const RAYON = 7

export type Capsule = { x: number; y: number; pouvoir: Pouvoir }
export type TypeEvenement = 'lance' | 'mur' | 'raquette' | 'casse' | 'libere' | 'capsule' | 'pouvoir' | 'rappel' | 'perdue' | 'etape' | 'gagne' | 'perdu'
export type Evenement = { type: TypeEvenement; x: number; y: number; n: number; memoire?: Memoire; pouvoir?: Pouvoir }
// `cible` : l'abscisse visée à la souris ou au doigt (sinon null) ; `axe` : -1, 0 ou 1 aux flèches.
export type Commande = { cible: number | null; axe: number; lancer: boolean; rappel: boolean }
export type Fabrique = (etape: number) => { niveau: Niveau; duree: number }

export type Partie = {
  l: number
  h: number
  etape: number
  total: number
  fabrique: Fabrique
  niveau: Niveau
  temps: number
  phase: Phase
  attente: number
  pause: boolean
  raquette: { x: number; y: number; l: number; h: number; base: number }
  balles: Balle[]
  vitesse: number
  capsules: Capsule[]
  pouvoirs: Record<'large' | 'lent' | 'traverse', number>
  suivant: number
  cassees: number
  charge: number
  vies: number
  score: number
  serie: number
  serieMax: number
  tenue: number
  liberes: Memoire[]
  manques: Memoire[]
  evenements: Evenement[]
}

export function creerPartie(l: number, h: number, total: number, fabrique: Fabrique): Partie {
  const base = Math.max(76, Math.min(150, l * 0.12))
  const premiere = fabrique(0)
  const p: Partie = {
    l,
    h,
    etape: 0,
    total,
    fabrique,
    niveau: premiere.niveau,
    temps: premiere.duree,
    phase: 'service',
    attente: 0,
    pause: false,
    raquette: { x: l / 2, y: h - 34, l: base, h: 12, base },
    balles: [],
    vitesse: Math.max(360, Math.min(600, h * 0.72)),
    capsules: [],
    pouvoirs: { large: 0, lent: 0, traverse: 0 },
    suivant: 0,
    cassees: 0,
    charge: 0,
    vies: VIES,
    score: 0,
    serie: 0,
    serieMax: 0,
    tenue: 0,
    liberes: [],
    manques: [],
    evenements: [],
  }
  servir(p)
  return p
}

// Fait vivre la partie pendant `dt` secondes ; renvoie ce qui s'est passé (le même tableau, vidé à chaque appel).
export function avancer(p: Partie, dt: number, cmd: Commande): Evenement[] {
  const ev = p.evenements
  ev.length = 0
  if (p.pause || p.phase === 'gagne' || p.phase === 'perdu') return ev
  deplacer(p, dt, cmd)
  if (p.phase === 'transition') transiter(p, dt)
  else if (p.phase === 'service') engager(p, cmd)
  else jouer(p, dt, cmd)
  return ev
}

function noter(p: Partie, type: TypeEvenement, x: number, y: number, n = 0, extra: Partial<Evenement> = {}) {
  p.evenements.push({ type, x, y, n, ...extra })
}

function deplacer(p: Partie, dt: number, cmd: Commande) {
  const r = p.raquette
  if (cmd.cible === null) r.x += cmd.axe * VITESSE_RAQUETTE * dt
  else r.x = cmd.cible
  r.x = Math.max(r.l / 2, Math.min(p.l - r.l / 2, r.x))
}

// Une sphère posée sur le dispositif, qui le suit jusqu'au lancer.
function servir(p: Partie) {
  p.phase = 'service'
  p.balles = [{ x: p.raquette.x, y: p.raquette.y - RAYON, vx: 0, vy: 0, r: RAYON }]
}

function engager(p: Partie, cmd: Commande) {
  const b = p.balles[0]
  b.x = p.raquette.x
  b.y = p.raquette.y - b.r
  if (!cmd.lancer) return
  // Un départ légèrement en biais : tout droit, la sphère reviendrait sur le dispositif sans rien toucher de neuf.
  renvoi(b, p.raquette.x - p.raquette.l * 0.12, p.raquette.l, p.vitesse)
  p.phase = 'jeu'
  noter(p, 'lance', b.x, b.y)
}

function jouer(p: Partie, dt: number, cmd: Commande) {
  p.temps -= dt
  for (const k of ['large', 'lent', 'traverse'] as const) p.pouvoirs[k] = Math.max(0, p.pouvoirs[k] - dt)
  p.raquette.l = p.pouvoirs.large > 0 ? p.raquette.base * 1.6 : p.raquette.base
  p.tenue -= dt
  if (p.serie > 0 && p.tenue <= 0) p.serie = 0
  if (cmd.rappel && p.charge >= CHARGE_RAPPEL) rappeler(p)
  tomber(p, dt)
  const lent = p.pouvoirs.lent > 0 ? 0.6 : 1
  // Une brique peut finir l'étape : la boucle s'arrête dès que la phase change.
  for (let i = p.balles.length - 1; i >= 0 && p.phase === 'jeu'; i--) {
    if (!voler(p, p.balles[i], dt * lent)) p.balles.splice(i, 1)
  }
  if (p.phase !== 'jeu') return
  if (p.balles.length === 0) perdreBalle(p)
  else if (p.temps <= 0) finirEtape(p)
}

// Fait avancer une sphère par petits pas. Renvoie faux si elle est sortie par le bas.
function voler(p: Partie, b: Balle, dt: number) {
  const n = sousPas(p.vitesse, dt, b.r)
  const pas = dt / n
  const r = p.raquette
  for (let k = 0; k < n && p.phase === 'jeu'; k++) {
    b.x += b.vx * pas
    b.y += b.vy * pas
    if (murs(b, p.l)) noter(p, 'mur', b.x, b.y)
    if (b.vy > 0 && contact(b, { x: r.x - r.l / 2, y: r.y, l: r.l, h: r.h })) {
      renvoi(b, r.x, r.l, p.vitesse)
      b.y = r.y - b.r
      noter(p, 'raquette', b.x, b.y)
    }
    if (b.y - b.r > p.h) return false
    frapper(p, b)
  }
  return true
}

// La première brique debout que la sphère touche prend le coup ; la balle qui traverse ne rebondit pas.
function frapper(p: Partie, b: Balle) {
  for (const br of p.niveau.briques) {
    if (!br.vivante) continue
    const c = contact(b, br)
    if (!c) continue
    if (p.pouvoirs.traverse <= 0) {
      reflechir(b, c)
      regler(b, p.vitesse)
    }
    casser(p, br)
    return
  }
}

function casser(p: Partie, br: Brique) {
  br.vivante = false
  p.serie++
  p.serieMax = Math.max(p.serieMax, p.serie)
  p.tenue = TENUE
  p.score += 10 * multiplicateur(p.serie)
  p.charge = Math.min(CHARGE_RAPPEL, p.charge + 1)
  p.cassees++
  const x = br.x + br.l / 2
  const y = br.y + br.h / 2
  noter(p, 'casse', x, y, p.serie)
  if (p.cassees % TOUTES_LES === 0) {
    const pouvoir = POUVOIRS[p.suivant % POUVOIRS.length]
    p.suivant++
    p.capsules.push({ x, y, pouvoir })
    noter(p, 'capsule', x, y, 0, { pouvoir })
  }
  const cartel = p.niveau.cartels[br.cartel]
  cartel.restantes--
  if (!cartel.libere && cartel.total - cartel.restantes >= aCasser(cartel.total)) liberer(p, cartel, br.cartel)
  if (p.niveau.cartels.every((c) => c.libere)) finirEtape(p)
}

// Combien de briques casser pour libérer un souvenir (en entiers : 5 × 0,2 ne fait pas tout à fait 1 en virgule flottante).
export const aCasser = (total: number) => Math.ceil(total * SEUIL_LIBERE - 1e-9)

// Un souvenir libéré : ses derniers mots se réparent d'eux-mêmes, et il rejoint les archives retrouvées.
function liberer(p: Partie, cartel: Cartel, index: number) {
  cartel.libere = true
  cartel.restantes = 0
  for (const br of p.niveau.briques) if (br.cartel === index) br.vivante = false
  p.score += 100
  p.liberes.push(cartel.memoire)
  noter(p, 'libere', cartel.rect.x + cartel.rect.l / 2, cartel.rect.y + cartel.rect.h / 2, p.liberes.length, { memoire: cartel.memoire })
}

function finirEtape(p: Partie) {
  const tout = p.niveau.cartels.every((c) => c.libere)
  const bonus = tout ? Math.ceil(Math.max(0, p.temps)) * 5 : 0
  p.score += bonus
  for (const c of p.niveau.cartels) if (!c.libere) p.manques.push(c.memoire)
  p.balles.length = 0
  p.capsules.length = 0
  p.phase = 'transition'
  p.attente = TRANSITION
  noter(p, 'etape', p.l / 2, p.h / 2, bonus)
}

function transiter(p: Partie, dt: number) {
  p.attente -= dt
  if (p.attente > 0) return
  if (p.etape + 1 >= p.total) {
    p.phase = 'gagne'
    noter(p, 'gagne', p.l / 2, p.h / 2, p.score)
    return
  }
  p.etape++
  const suite = p.fabrique(p.etape)
  p.niveau = suite.niveau
  p.temps = suite.duree
  servir(p)
}

function perdreBalle(p: Partie) {
  p.vies--
  p.serie = 0
  noter(p, 'perdue', p.raquette.x, p.h, p.vies)
  if (p.vies > 0) return servir(p)
  for (const c of p.niveau.cartels) if (!c.libere) p.manques.push(c.memoire)
  p.capsules.length = 0
  p.phase = 'perdu'
  noter(p, 'perdu', p.l / 2, p.h / 2, p.score)
}

// Le rappel temporel : toutes les sphères reviennent au-dessus du dispositif et repartent, en éventail.
function rappeler(p: Partie) {
  p.charge = 0
  const r = p.raquette
  p.balles.forEach((b, i) => {
    b.x = r.x + (i - (p.balles.length - 1) / 2) * b.r * 3
    b.y = r.y - b.r - 2
    renvoi(b, r.x - (b.x - r.x) * 0.6, r.l, p.vitesse)
  })
  noter(p, 'rappel', r.x, r.y)
}

function tomber(p: Partie, dt: number) {
  const r = p.raquette
  for (let i = p.capsules.length - 1; i >= 0; i--) {
    const c = p.capsules[i]
    c.y += CHUTE_CAPSULE * dt
    const attrapee = c.y >= r.y - 8 && c.y <= r.y + r.h + 8 && Math.abs(c.x - r.x) <= r.l / 2 + 10
    if (attrapee) appliquer(p, c.pouvoir, c.x, c.y)
    if (attrapee || c.y > p.h + 20) p.capsules.splice(i, 1)
  }
}

function appliquer(p: Partie, pouvoir: Pouvoir, x: number, y: number) {
  if (pouvoir === 'multi') {
    const modele = p.balles[0]
    if (modele) {
      for (const angle of [-0.5, 0.5]) p.balles.push({ ...modele, vx: Math.sin(angle) * p.vitesse, vy: -Math.cos(angle) * p.vitesse })
    }
  } else p.pouvoirs[pouvoir] = DUREE_POUVOIR
  p.score += 25
  noter(p, 'pouvoir', x, y, 0, { pouvoir })
}
