// La petite physique du casse-site : une balle ronde, des rectangles, rien d'autre.
// Des fonctions simples, sans navigateur : ce sont elles que les tests exercent.
export type Rect = { x: number; y: number; l: number; h: number }
export type Balle = { x: number; y: number; vx: number; vy: number; r: number }
export type Contact = { nx: number; ny: number; e: number }

// La balle touche-t-elle ce rectangle ? Renvoie la normale (toujours selon un axe, comme dans les
// casse-briques d'arcade : un rebond net, même sur la jointure de deux mots) et l'enfoncement.
export function contact(b: Balle, r: Rect): Contact | null {
  const dx = b.x - (r.x + r.l / 2)
  const dy = b.y - (r.y + r.h / 2)
  const ex = b.r + r.l / 2 - Math.abs(dx)
  const ey = b.r + r.h / 2 - Math.abs(dy)
  if (ex <= 0 || ey <= 0) return null
  // Dans un coin, le carré qui entoure la balle touche avant elle : on vérifie le vrai cercle.
  const px = Math.max(r.x, Math.min(b.x, r.x + r.l))
  const py = Math.max(r.y, Math.min(b.y, r.y + r.h))
  if ((b.x - px) ** 2 + (b.y - py) ** 2 > b.r * b.r) return null
  return ex < ey ? { nx: dx < 0 ? -1 : 1, ny: 0, e: ex } : { nx: 0, ny: dy < 0 ? -1 : 1, e: ey }
}

// Sort la balle du rectangle et renverse sa vitesse le long de la normale.
export function reflechir(b: Balle, c: Contact) {
  b.x += c.nx * c.e
  b.y += c.ny * c.e
  const v = b.vx * c.nx + b.vy * c.ny
  if (v < 0) {
    b.vx -= 2 * v * c.nx
    b.vy -= 2 * v * c.ny
  }
}

// Part minimale de vitesse verticale : une balle presque horizontale mettrait une éternité à revenir.
export const PENTE_MIN = 0.3

// Remet la balle à la bonne vitesse, sans la laisser filer à l'horizontale.
export function regler(b: Balle, vitesse: number) {
  const v = Math.hypot(b.vx, b.vy)
  let ux = v > 0 ? b.vx / v : 0
  let uy = v > 0 ? b.vy / v : -1
  if (Math.abs(uy) < PENTE_MIN) {
    uy = uy < 0 ? -PENTE_MIN : PENTE_MIN
    ux = (ux < 0 ? -1 : 1) * Math.sqrt(1 - PENTE_MIN * PENTE_MIN)
  }
  b.vx = ux * vitesse
  b.vy = uy * vitesse
}

// Le renvoi de la raquette : l'endroit touché décide de l'angle (au centre, tout droit ; au bord, 60°).
// C'est ce qui permet de viser.
export const ANGLE_MAX = Math.PI / 3
export function renvoi(b: Balle, centre: number, largeur: number, vitesse: number) {
  const k = Math.max(-1, Math.min(1, (b.x - centre) / (largeur / 2)))
  b.vx = Math.sin(k * ANGLE_MAX) * vitesse
  b.vy = -Math.cos(k * ANGLE_MAX) * vitesse
}

// Les murs de gauche, de droite et du haut. Renvoie vrai si la balle en a touché un.
export function murs(b: Balle, largeur: number) {
  let touche = false
  if (b.x < b.r) {
    b.x = b.r
    b.vx = Math.abs(b.vx)
    touche = true
  } else if (b.x > largeur - b.r) {
    b.x = largeur - b.r
    b.vx = -Math.abs(b.vx)
    touche = true
  }
  if (b.y < b.r) {
    b.y = b.r
    b.vy = Math.abs(b.vy)
    touche = true
  }
  return touche
}

// Combien de petits pas pour une image : la balle n'avance jamais de plus des deux tiers de son rayon
// d'un coup, sinon elle traverserait un mot sans le voir.
export const sousPas = (vitesse: number, dt: number, rayon: number) => Math.max(1, Math.ceil((vitesse * dt) / (rayon * 0.66)))
