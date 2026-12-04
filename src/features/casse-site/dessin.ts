import { prng } from '../musee/hasard'
import type { Style } from './niveau'
import { emballe, TENUE, type Bonus, type Brique, type Partie } from './partie'

// Ce qu'on voit et ce qu'on ressent : les briques redessinées comme dans la page, les éclats de lettres,
// le tremblement de l'écran, l'écrasement de la balle et de la raquette, et la page qui se reconstruit.
// Les couleurs sont celles du musée, pas une de plus.
export const ENCRE = '#0d0d10'
export const PAPIER = '#f2efe9'
export const SIGNAL = '#ff5a1f'
const MONO = '600 10px ui-monospace, "Cascadia Code", Menlo, monospace'

export type Particule = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; vie: number; duree: number; texte: string; style: number; echelle: number }
export type Flottant = { x: number; y: number; texte: string; vie: number }

export type Effets = {
  particules: Particule[]
  flottants: Flottant[]
  // Le tremblement : sa force en pixels, ce qu'il lui reste à vivre, sa durée totale.
  force: number
  reste: number
  duree: number
  eclair: number
  // 0 : les briques sont à leur place dans la page ; 1 : à leur place dans le jeu.
  cadre: number
  // L'avancement de la reconstruction, de 0 à 1 (-1 : on joue).
  retour: number
  temps: number
  calme: boolean
  hasard: () => number
}

export const creerEffets = (calme: boolean, graine = 7): Effets => ({
  particules: [],
  flottants: [],
  force: 0,
  reste: 0,
  duree: 1,
  eclair: 0,
  cadre: 0,
  retour: -1,
  temps: 0,
  calme,
  hasard: prng(graine),
})

export const PARTICULES_MAX = 420
export const DUREE_FLOTTANT = 0.7
// Un mot annonce son retour un peu avant de se reformer.
export const ANNONCE = 1.4
// Pendant la reconstruction, les briques reviennent l'une après l'autre, dans l'ordre de la lecture.
const ETALEMENT = 1.6

// Une brique casse : ses lettres volent en éclats (6 à 12 morceaux, qui vivent de 0,3 à 0,5 s).
// En mode calme, le mot s'efface simplement sur place.
export function eclats(fx: Effets, br: Brique, grand = false) {
  const echelle = br.l / br.pl
  const cx = br.x + br.l / 2
  const cy = br.y + br.h / 2
  if (fx.calme) {
    fx.particules.push({ x: cx, y: cy, vx: 0, vy: 0, rot: 0, vr: 0, vie: 0.3, duree: 0.3, texte: br.texte, style: br.style, echelle })
    return
  }
  const lettres = Array.from(br.texte)
  const nombre = grand ? lettres.length + 24 : Math.max(6, Math.min(12, lettres.length))
  for (let i = 0; i < nombre && fx.particules.length < PARTICULES_MAX; i++) {
    const angle = fx.hasard() * Math.PI * 2
    const elan = (grand ? 160 : 90) + fx.hasard() * 260
    const duree = (0.3 + fx.hasard() * 0.2) * (grand ? 2.4 : 1)
    fx.particules.push({
      x: br.x + (br.l * ((i % Math.max(1, lettres.length)) + 0.5)) / Math.max(1, lettres.length),
      y: cy,
      vx: Math.cos(angle) * elan,
      vy: Math.sin(angle) * elan - 140,
      rot: 0,
      vr: (fx.hasard() - 0.5) * 16,
      vie: duree,
      duree,
      // Au-delà des lettres du mot, de simples éclats.
      texte: lettres[i] ?? '',
      style: br.style,
      echelle,
    })
  }
}

// Un petit texte qui monte et s'efface (le multiplicateur qui vient de grimper).
export function flotter(fx: Effets, x: number, y: number, texte: string) {
  if (!fx.calme) fx.flottants.push({ x, y, texte, vie: DUREE_FLOTTANT })
}

// Fait trembler l'écran : `force` pixels au départ, qui s'éteignent en `duree` secondes.
// Un tremblement plus faible ne remplace pas un plus fort déjà en cours.
export function secouer(fx: Effets, force: number, duree: number) {
  if (fx.calme || force < amplitude(fx)) return
  fx.force = force
  fx.reste = duree
  fx.duree = duree
}

// L'amplitude du tremblement à cet instant : elle retombe vite au début, doucement à la fin.
export const amplitude = (fx: Effets) => (fx.reste > 0 ? fx.force * (fx.reste / fx.duree) ** 2 : 0)

export function animer(fx: Effets, dt: number) {
  fx.temps += dt
  fx.reste = Math.max(0, fx.reste - dt)
  fx.eclair = Math.max(0, fx.eclair - dt * 5)
  for (let i = fx.particules.length - 1; i >= 0; i--) {
    const p = fx.particules[i]
    p.vie -= dt
    if (p.vie <= 0) {
      fx.particules[i] = fx.particules[fx.particules.length - 1]
      fx.particules.pop()
      continue
    }
    p.vy += 900 * dt * (p.vx === 0 && p.vr === 0 ? 0 : 1)
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.rot += p.vr * dt
  }
  for (let i = fx.flottants.length - 1; i >= 0; i--) {
    const f = fx.flottants[i]
    f.vie -= dt
    f.y -= 46 * dt
    if (f.vie <= 0) fx.flottants.splice(i, 1)
  }
}

// Où en est une brique cassée dans son retour, de 0 (pas encore partie) à 1 (à sa place).
export function arrivee(fx: Effets, rang: number, total: number) {
  if (fx.retour < 0) return 0
  return Math.max(0, Math.min(1, fx.retour * (1 + ETALEMENT) - (rang / Math.max(1, total)) * ETALEMENT))
}

export const NOMS: Record<Bonus, string> = { eclats: 'ÉCLATS', ancre: 'ANCRE', ralenti: 'RALENTI' }

// `ox` : le décalage du terrain depuis le bord gauche de l'écran ; `sx`, `sy` : le tremblement de cette image.
type Toile = { ctx: CanvasRenderingContext2D; dpr: number; ox: number; sx: number; sy: number; styles: Style[]; style: number }
const toile: Toile = { ctx: null as unknown as CanvasRenderingContext2D, dpr: 1, ox: 0, sx: 0, sy: 0, styles: [], style: -1 }

// Place le repère au centre d'un objet du terrain, avec son écrasement et sa rotation.
function poser(x: number, y: number, ex = 1, ey = 1, rot = 0) {
  const { ctx, dpr } = toile
  ctx.setTransform(dpr, 0, 0, dpr, (x + toile.ox + toile.sx) * dpr, (y + toile.sy) * dpr)
  if (rot !== 0) ctx.rotate(rot)
  if (ex !== 1 || ey !== 1) ctx.scale(ex, ey)
}

// Changer de police coûte cher : on ne le fait que quand le style change vraiment.
function encrer(style: number) {
  if (toile.style === style) return
  toile.style = style
  toile.ctx.font = toile.styles[style].police
  toile.ctx.letterSpacing = toile.styles[style].espacement
}

function ecrire(br: Brique, couleur: string) {
  const { ctx } = toile
  encrer(br.style)
  ctx.fillStyle = couleur
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(br.texte, -br.pl / 2, -br.ph / 2 + br.monte)
}

function pilule(l: number, h: number, rayon: number) {
  const { ctx } = toile
  ctx.beginPath()
  ctx.roundRect(-l / 2, -h / 2, l, h, Math.min(rayon, h / 2))
}

function bouton(br: Brique, s: Style, abimee: boolean) {
  const { ctx } = toile
  pilule(br.pl, br.ph, s.rayon)
  ctx.fillStyle = s.fond
  ctx.fill()
  ctx.strokeStyle = abimee ? SIGNAL : s.bord
  ctx.lineWidth = abimee ? 1.5 : 1
  ctx.stroke()
  if (abimee) {
    // Une fêlure en travers du bouton.
    ctx.beginPath()
    ctx.moveTo(-br.pl * 0.08, -br.ph / 2)
    ctx.lineTo(br.pl * 0.03, -br.ph * 0.05)
    ctx.lineTo(-br.pl * 0.05, br.ph * 0.1)
    ctx.lineTo(br.pl * 0.06, br.ph / 2)
    ctx.stroke()
  }
  encrer(br.style)
  ctx.fillStyle = abimee ? SIGNAL : s.couleur
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(br.texte, 0, 0)
}

function point(br: Brique, s: Style) {
  const { ctx } = toile
  ctx.beginPath()
  ctx.arc(0, 0, br.pl / 2, 0, Math.PI * 2)
  ctx.fillStyle = s.fond
  ctx.fill()
  ctx.strokeStyle = s.bord
  ctx.lineWidth = 1.5
  ctx.stroke()
}

// La date abîmée : des fêlures qui la traversent, et à côté d'elle ce qu'il lui reste de résistance.
function blessures(br: Brique) {
  const { ctx } = toile
  ctx.strokeStyle = ENCRE
  ctx.lineWidth = Math.max(2, br.ph * 0.035)
  for (let j = 0; j < br.pvMax - br.pv; j++) {
    const x = -br.pl / 2 + br.pl * ((j * 0.618 + 0.21) % 1)
    ctx.beginPath()
    ctx.moveTo(x, -br.ph / 2 - 4)
    ctx.lineTo(x + br.pl * 0.05, -br.ph * 0.12)
    ctx.lineTo(x - br.pl * 0.03, br.ph * 0.16)
    ctx.lineTo(x + br.pl * 0.04, br.ph / 2 + 4)
    ctx.stroke()
  }
  for (let j = 0; j < br.pvMax; j++) {
    ctx.fillStyle = j < br.pv ? SIGNAL : 'rgba(242, 239, 233, 0.22)'
    ctx.beginPath()
    ctx.arc(br.pl / 2 + 22 + j * 15, 0, 4, 0, Math.PI * 2)
    ctx.fill()
  }
}

function dessinerBrique(br: Brique, rang: number, total: number, fx: Effets) {
  const { ctx } = toile
  const c = fx.cadre
  const l = br.pl + (br.l - br.pl) * c
  const h = br.ph + (br.h - br.ph) * c
  // Sa place dans la page est mesurée depuis le bord de l'écran, sa place dans le jeu depuis celui du terrain.
  const depart = br.px - toile.ox
  let x = depart + (br.x - depart) * c + l / 2
  let y = br.py + (br.y - br.py) * c + h / 2
  const k = l / br.pl
  const s = toile.styles[br.style]
  let alpha = s.alpha
  let rot = 0
  if (!br.vivante) {
    const t = arrivee(fx, rang, total)
    if (t <= 0) {
      // Bientôt de retour : son fantôme apparaît, à la couleur du signal.
      if (br.retour > 0 && br.retour < ANNONCE) {
        poser(x, y, k, k)
        ctx.globalAlpha = 0.45 * (1 - br.retour / ANNONCE)
        ecrire(br, SIGNAL)
      }
      return
    }
    // La brique revient de là où ses éclats sont tombés, en tournant, et se pose à sa place.
    const loin = fx.calme ? 0 : (1 - t) ** 3
    const angle = rang * 2.399963
    x += Math.cos(angle) * 170 * loin
    y += (Math.sin(angle) * 120 + 190) * loin
    rot = Math.sin(rang * 7.13) * 1.5 * loin
    alpha *= Math.min(1, t * 2.5)
  }
  const choc = fx.calme ? 0 : Math.max(0, 1 - br.pop / 0.16)
  poser(x, y, k * (1 + 0.3 * choc), k * (1 - 0.3 * choc), rot)
  ctx.globalAlpha = alpha
  const abimee = br.vivante && br.pv < br.pvMax
  if (br.genre === 'point') point(br, s)
  else if (br.genre === 'bouton') bouton(br, s, abimee)
  else ecrire(br, abimee ? SIGNAL : s.couleur)
  if (br.genre === 'date' && br.vivante && c > 0.99 && fx.retour < 0) blessures(br)
}

function dessinerBalles(p: Partie, fx: Effets) {
  const { ctx } = toile
  for (const b of p.balles) {
    // Une traînée derrière la balle, puis la balle : étirée dans le sens du mouvement juste après un choc.
    // Emballée, elle vire au blanc et sa traînée s'allonge.
    const vive = emballe(p)
    const rayon = b.r + 1.5
    poser(b.x, b.y)
    ctx.globalAlpha = (vive ? 0.5 : 0.3) * fx.cadre
    ctx.strokeStyle = SIGNAL
    ctx.lineWidth = rayon * 1.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-b.vx * (vive ? 0.09 : 0.04), -b.vy * (vive ? 0.09 : 0.04))
    ctx.stroke()
    const choc = fx.calme ? 0 : Math.max(0, 1 - b.choc / 0.14)
    poser(b.x, b.y, 1 + 0.3 * choc, 1 - 0.3 * choc, Math.atan2(b.vy, b.vx))
    ctx.globalAlpha = fx.cadre
    ctx.fillStyle = vive ? PAPIER : SIGNAL
    ctx.beginPath()
    ctx.arc(0, 0, rayon, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = vive ? SIGNAL : ENCRE
    ctx.beginPath()
    ctx.arc(0, 0, rayon * 0.42, 0, Math.PI * 2)
    ctx.fill()
  }
}

function dessinerTerrain(p: Partie, fx: Effets) {
  const { ctx } = toile
  // Les deux murs du terrain, à peine visibles.
  poser(0, 0)
  ctx.globalAlpha = fx.cadre * 0.16
  ctx.fillStyle = PAPIER
  ctx.fillRect(-1, 0, 1, p.bas)
  ctx.fillRect(p.l, 0, 1, p.bas)
  ctx.globalAlpha = fx.cadre
  if (p.filet) {
    // L'ancre : une ligne tendue sous la raquette, qui retiendra la balle une fois.
    poser(0, 0)
    ctx.strokeStyle = SIGNAL
    ctx.lineWidth = 2
    ctx.setLineDash([10, 7])
    ctx.beginPath()
    ctx.moveTo(0, p.bas)
    ctx.lineTo(p.l, p.bas)
    ctx.stroke()
    ctx.setLineDash([])
  }
  toile.style = -1
  ctx.font = MONO
  ctx.letterSpacing = '1.5px'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const capsule of p.capsules) {
    poser(capsule.x, capsule.y)
    pilule(74, 22, 11)
    ctx.fillStyle = ENCRE
    ctx.fill()
    ctx.strokeStyle = SIGNAL
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = SIGNAL
    ctx.fillText(NOMS[capsule.genre], 0, 1)
  }
  const r = p.raquette
  const choc = fx.calme ? 0 : Math.max(0, 1 - r.ecrase / 0.14)
  poser(r.x, r.y + r.h / 2, 1 + 0.15 * choc, 1 - 0.3 * choc)
  pilule(r.l, r.h, r.h / 2)
  ctx.fillStyle = PAPIER
  ctx.fill()
  if (p.ralenti > 0) {
    ctx.strokeStyle = SIGNAL
    ctx.lineWidth = 3
    ctx.stroke()
  }
  // La série en cours se lit dans la raquette : une jauge qui se vide tant qu'aucune brique ne casse.
  const tenue = p.serie > 1 ? Math.max(0, p.tenue / TENUE) : 0
  if (tenue > 0) {
    ctx.fillStyle = SIGNAL
    ctx.beginPath()
    ctx.roundRect((-(r.l - 8) / 2) * tenue, -2, (r.l - 8) * tenue, 4, 2)
    ctx.fill()
  }
}

function dessinerEclats(fx: Effets) {
  const { ctx } = toile
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const e of fx.particules) {
    const s = toile.styles[e.style]
    poser(e.x, e.y, e.echelle, e.echelle, e.rot)
    ctx.globalAlpha = s.alpha * Math.min(1, (e.vie / e.duree) * 1.6)
    ctx.fillStyle = e.texte ? s.couleur : SIGNAL
    if (e.texte) {
      encrer(e.style)
      ctx.fillText(e.texte, 0, 0)
    } else ctx.fillRect(-2, -2, 4, 4)
  }
  toile.style = -1
  ctx.font = MONO
  ctx.letterSpacing = '1.5px'
  ctx.fillStyle = SIGNAL
  for (const f of fx.flottants) {
    poser(f.x, f.y, 1.4, 1.4)
    ctx.globalAlpha = Math.min(1, (f.vie / DUREE_FLOTTANT) * 2)
    ctx.fillText(f.texte, 0, 0)
  }
}

// Dessine une image du jeu. `dpr` : la densité de pixels de la toile.
export function dessiner(ctx: CanvasRenderingContext2D, p: Partie, fx: Effets, styles: Style[], dpr: number) {
  toile.ctx = ctx
  toile.dpr = dpr
  toile.styles = styles
  toile.style = -1
  // Le tremblement déplace tout le dessin de quelques pixels, dans une direction qui change à chaque image.
  const force = amplitude(fx)
  toile.sx = force > 0 ? (fx.hasard() * 2 - 1) * force : 0
  toile.sy = force > 0 ? (fx.hasard() * 2 - 1) * force : 0
  toile.ox = p.ox
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, p.l + 2 * p.ox, p.h)
  for (let i = 0; i < p.briques.length; i++) dessinerBrique(p.briques[i], i, p.briques.length, fx)
  // Le terrain apparaît avec le recul de la page, et s'efface quand elle se reconstruit.
  if (fx.retour < 0 && fx.cadre > 0) {
    dessinerTerrain(p, fx)
    dessinerBalles(p, fx)
  }
  dessinerEclats(fx)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (fx.eclair > 0) {
    // La date cède : un éclair blanc, très bref.
    ctx.globalAlpha = fx.eclair * 0.3
    ctx.fillStyle = PAPIER
    ctx.fillRect(0, 0, p.l + 2 * p.ox, p.h)
  }
  ctx.globalAlpha = 1
}
