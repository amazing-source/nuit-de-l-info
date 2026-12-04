import type { Balle } from '../casse-site/physique'
import type { Brique, Cartel } from './niveau'
import type { Capsule, Partie, Pouvoir } from './partie'
import { PERIODES } from './periodes'

// Le dessin d'ANOMALIE 2046, aux couleurs de Capgemini : bleu nuit, bleu Capgemini, bleu vif,
// un vert acide pour ce qui est imaginé. La corruption est un bloc bleu plein de glyphes brouillés ;
// cassée, elle laisse lire le vrai texte du cartel.
export const COULEURS = {
  nuit: '#061a33',
  grille: 'rgba(18, 171, 219, 0.07)',
  bleu: '#0070ad',
  vif: '#12abdb',
  blanc: '#ffffff',
  texte: '#d9e8f3',
  fiction: '#95e616',
  alerte: '#ff304c',
} as const

export const POLICE = '"Ubuntu", "Segoe UI", system-ui, -apple-system, sans-serif'
export const police = (taille: number, gras: boolean) => `${gras ? 700 : 400} ${taille}px ${POLICE}`

const SIGNES: Record<Pouvoir, string> = { multi: '×3', large: '⟷', lent: '◷', traverse: '➝' }

export function dessiner(ctx: CanvasRenderingContext2D, p: Partie, temps: number, reduit: boolean) {
  fond(ctx, p)
  for (const c of p.niveau.cartels) cadre(ctx, c)
  ctx.textBaseline = 'alphabetic'
  p.niveau.briques.forEach((br, i) => {
    if (br.vivante) corrompue(ctx, br, i, temps, reduit)
    else lisible(ctx, br, p.niveau.cartels[br.cartel])
  })
  for (const c of p.capsules) capsule(ctx, c)
  raquette(ctx, p)
  for (const b of p.balles) sphere(ctx, b, p.pouvoirs.traverse > 0)
  if (p.phase === 'transition') bandeau(ctx, p)
}

// Un fond bleu nuit quadrillé, comme un plan d'architecte.
function fond(ctx: CanvasRenderingContext2D, p: Partie) {
  ctx.fillStyle = COULEURS.nuit
  ctx.fillRect(0, 0, p.l, p.h)
  ctx.strokeStyle = COULEURS.grille
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0; x < p.l; x += 48) {
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, p.h)
  }
  for (let y = 0; y < p.h; y += 48) {
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(p.l, y + 0.5)
  }
  ctx.stroke()
}

function cadre(ctx: CanvasRenderingContext2D, c: Cartel) {
  const { x, y, l, h } = c.rect
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
  ctx.fillRect(x, y, l, h)
  ctx.fillStyle = c.memoire.reel ? COULEURS.vif : COULEURS.fiction
  ctx.fillRect(x, y, 3, h)
  if (!c.libere) return
  ctx.strokeStyle = c.memoire.reel ? COULEURS.vif : COULEURS.fiction
  ctx.lineWidth = 1.5
  ctx.strokeRect(x + 0.5, y + 0.5, l - 1, h - 1)
}

function lisible(ctx: CanvasRenderingContext2D, br: Brique, c: Cartel) {
  ctx.font = police(br.taille, br.gras)
  ctx.fillStyle = br.genre === 'etiquette' ? (c.memoire.reel ? COULEURS.vif : COULEURS.fiction) : br.genre === 'titre' ? COULEURS.blanc : COULEURS.texte
  ctx.fillText(br.texte, br.tx, br.base)
}

// La corruption : un bloc bleu Capgemini où défilent des glyphes brouillés (immobiles si le visiteur
// demande moins d'animations).
function corrompue(ctx: CanvasRenderingContext2D, br: Brique, i: number, temps: number, reduit: boolean) {
  // Un joint d'un pixel entre deux briques, et une arête claire en haut : on voit qu'elles se cassent une à une.
  ctx.fillStyle = COULEURS.bleu
  ctx.fillRect(br.x + 1, br.y + 1, br.l - 2, br.h - 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.fillRect(br.x + 1, br.y + 1, br.l - 2, 1)
  const n = br.brouille.length
  const decalage = reduit ? 0 : Math.floor(temps * 6 + i) % Math.max(1, n)
  ctx.save()
  ctx.beginPath()
  ctx.rect(br.x, br.y, br.l, br.h)
  ctx.clip()
  ctx.font = police(br.taille, false)
  ctx.fillStyle = 'rgba(18, 171, 219, 0.75)'
  ctx.fillText(br.brouille.slice(decalage) + br.brouille.slice(0, decalage), br.tx, br.base)
  ctx.restore()
}

function capsule(ctx: CanvasRenderingContext2D, c: Capsule) {
  ctx.fillStyle = COULEURS.vif
  ctx.fillRect(c.x - 17, c.y - 9, 34, 18)
  ctx.fillStyle = COULEURS.nuit
  ctx.font = police(12, true)
  ctx.textAlign = 'center'
  ctx.fillText(SIGNES[c.pouvoir], c.x, c.y + 4)
  ctx.textAlign = 'start'
}

function raquette(ctx: CanvasRenderingContext2D, p: Partie) {
  const r = p.raquette
  ctx.fillStyle = p.pouvoirs.large > 0 ? COULEURS.blanc : COULEURS.vif
  ctx.fillRect(r.x - r.l / 2, r.y, r.l, r.h)
  ctx.fillStyle = COULEURS.blanc
  ctx.fillRect(r.x - r.l / 2, r.y, r.l, 2)
}

function sphere(ctx: CanvasRenderingContext2D, b: Balle, traverse: boolean) {
  ctx.fillStyle = traverse ? COULEURS.fiction : COULEURS.blanc
  ctx.beginPath()
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(18, 171, 219, 0.55)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2)
  ctx.stroke()
}

// Entre deux étapes : le rail avance, le nom de la période suivante passe à l'écran.
function bandeau(ctx: CanvasRenderingContext2D, p: Partie) {
  const suite = p.etape + 1 < p.total ? PERIODES[p.etape + 1] : undefined
  ctx.fillStyle = 'rgba(6, 26, 51, 0.82)'
  ctx.fillRect(0, 0, p.l, p.h)
  ctx.textAlign = 'center'
  ctx.fillStyle = COULEURS.vif
  ctx.font = police(14, true)
  ctx.fillText(suite ? `ÉTAPE ${p.etape + 2} / ${p.total}` : 'TERMINUS', p.l / 2, p.h / 2 - 30)
  ctx.fillStyle = COULEURS.blanc
  ctx.font = police(30, true)
  ctx.fillText(suite ? `${suite.debut}–${suite.fin}` : '2046', p.l / 2, p.h / 2 + 8)
  ctx.font = police(16, false)
  ctx.fillText(suite ? suite.nom : 'Le rail du temps arrive en 2046.', p.l / 2, p.h / 2 + 36)
  ctx.textAlign = 'start'
}
