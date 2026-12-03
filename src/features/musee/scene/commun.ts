import { CanvasTexture, SRGBColorSpace, type Material } from 'three'

// Les trois couleurs du musée, les mêmes que dans styles.css.
export const INK = '#0d0d10'
export const PAPER = '#f2efe9'
export const SIGNAL = '#ff5a1f'

// Rayon des grandes sphères de verre, et hauteur de leur centre au-dessus du pied du socle.
export const SPHERE = 0.8
export const SCULPT_Y = 1.78

// Mis à jour à chaque image par la caméra : wide = cartel à côté de la sphère ;
// sinon cartel en bas, sphère en haut (téléphone).
export const layout = { wide: true }

// Ce que reçoit chaque sculpture :
// - body et accent : ses deux matières (la pièce les fait se dissoudre, la sculpture n'a rien à faire) ;
// - live : faux quand la pièce est loin ou que tout est en pause, il faut alors arrêter de bouger ;
// - fade : 0 à 1, pour estomper au loin les sculptures qui ont leur propre shader.
export type SculptureProps = {
  body: Material
  accent: Material
  live: { current: boolean }
  fade: { current: number }
}

// Hasard reproductible : une sculpture a la même forme à chaque visite.
export function prng(seed: number) {
  return () => {
    seed = Math.trunc(seed + 0x6d2b79f5) % 0x100000000
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Petites textures de dégradé dessinées au vol : halos de lumière au sol, faisceaux, lueur de la porte.
function gradient(kind: 'radial' | 'vertical') {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const half = size / 2
  const fill = kind === 'radial' ? context.createRadialGradient(half, half, 0, half, half, half) : context.createLinearGradient(0, 0, 0, size)
  fill.addColorStop(0, 'rgba(255,255,255,1)')
  fill.addColorStop(0.4, 'rgba(255,255,255,0.32)')
  fill.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = fill
  context.fillRect(0, 0, size, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

// Un mot ou une année écrits sur une texture, en blanc : la couleur vient ensuite de la matière.
// `cadre` : un fond sombre et un filet, comme une plaque vissée sur un socle.
export function ecrire(texte: string, cadre = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const context = canvas.getContext('2d')
  if (!context) return texture
  if (cadre) {
    context.fillStyle = 'rgba(13,13,16,0.92)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = 'rgba(255,255,255,0.55)'
    context.lineWidth = 3
    context.strokeRect(5, 5, canvas.width - 10, canvas.height - 10)
  }
  context.font = '600 58px ui-monospace, "Cascadia Code", "SF Mono", Menlo, monospace'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#fff'
  context.fillText(texte, canvas.width / 2, 52)
  return texture
}

let cache: { radial: CanvasTexture; vertical: CanvasTexture } | null = null
export const textures = () => (cache ??= { radial: gradient('radial'), vertical: gradient('vertical') })
