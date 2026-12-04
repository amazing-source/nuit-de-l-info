import { FAMILIES, type Card } from '../cards'
import { FILLED, PICTOS } from '../pictos'

// La face d'une carte posée sur la table en 3D, peinte sur une toile 2D : la même carte que dans la page,
// son rang et sa couleur dans deux coins, son pictogramme, sa famille et son nom.

export const FACE = { width: 256, height: 358 }

// Carreau et cœur en rouge, comme dans un vrai jeu ; les autres à l'encre.
export const inkOf = (card: Card) => (card.family === 'vue' || card.family === 'navigation' ? '#c8102e' : '#15131a')

type Painter = Pick<
  CanvasRenderingContext2D,
  'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'font' | 'textAlign' | 'textBaseline' | 'fillRect' | 'strokeRect' | 'fillText' | 'save' | 'restore' | 'translate' | 'rotate' | 'scale'
> & { stroke?: (path: Path2D) => void; fill?: (path: Path2D) => void }

// Coupe un nom en lignes d'au plus `width` caractères, sans couper un mot.
export function lines(text: string, width: number) {
  const out: string[] = []
  for (const word of text.split(' ')) {
    const last = out.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= width) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
  }
  return out
}

export function paintFace(ctx: Painter, card: Card, makePath: ((d: string) => Path2D) | null) {
  const { width: w, height: h } = FACE
  const family = FAMILIES[card.family]
  const ink = inkOf(card)
  ctx.fillStyle = '#f2efe9'
  ctx.fillRect(0, 0, w, h)
  // Le filet intérieur, comme sur une carte à jouer.
  ctx.strokeStyle = '#cfc6e8'
  ctx.lineWidth = 3
  ctx.strokeRect(12, 12, w - 24, h - 24)

  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const corner = () => {
    ctx.font = '700 44px Georgia, serif'
    ctx.fillText(card.rank, 36, 42)
    ctx.font = '34px Georgia, serif'
    ctx.fillText(family.suit, 36, 82)
  }
  corner()
  ctx.save()
  ctx.translate(w, h)
  ctx.rotate(Math.PI)
  corner()
  ctx.restore()

  // Le pictogramme, au trait violet, sur sa pastille lavande.
  ctx.fillStyle = '#e6e0f5'
  ctx.fillRect(w / 2 - 62, 72, 124, 124)
  if (makePath && ctx.stroke && ctx.fill) {
    ctx.save()
    ctx.translate(w / 2 - 48, 86)
    ctx.scale(4, 4)
    ctx.strokeStyle = '#5236ab'
    ctx.fillStyle = '#5236ab'
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const filled = FILLED[card.id]
    if (filled) ctx.fill(makePath(filled))
    for (const d of PICTOS[card.id]) ctx.stroke(makePath(d))
    ctx.restore()
  }

  ctx.fillStyle = '#3d2590'
  ctx.font = '700 22px system-ui, sans-serif'
  ctx.fillText(family.label.toUpperCase(), w / 2, 226)
  ctx.fillStyle = '#0d0d10'
  ctx.font = '700 36px Georgia, serif'
  lines(card.name, 12).forEach((line, i) => ctx.fillText(line, w / 2, 268 + i * 40))
}
