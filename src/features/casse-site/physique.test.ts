import { describe, expect, it } from 'vitest'
import { ANGLE_MAX, PENTE_MIN, contact, murs, reflechir, regler, renvoi, sousPas, type Balle } from './physique'

// Une brique de 100 sur 20, posée de (0, 40) à (100, 60), et une balle de rayon 5.
const brique = { x: 0, y: 40, l: 100, h: 20 }
const balle = (x: number, y: number, vx = 0, vy = 0): Balle => ({ x, y, vx, vy, r: 5 })
const allure = (b: Balle) => Math.hypot(b.vx, b.vy)

describe('le contact de la balle et d’une brique', () => {
  it.each([
    ['par-dessous', 50, 62, { nx: 0, ny: 1, e: 3 }],
    ['par-dessus', 50, 37, { nx: 0, ny: -1, e: 2 }],
    ['par la gauche', -3, 50, { nx: -1, ny: 0, e: 2 }],
    ['par la droite', 103, 50, { nx: 1, ny: 0, e: 2 }],
  ])('%s : la normale suit un axe et dit de combien la balle est entrée', (_cote, x, y, attendu) => {
    expect(contact(balle(x, y), brique)).toEqual(attendu)
  })

  it.each([
    ['trop loin sur le côté', 200, 50],
    ['trop loin en dessous', 50, 100],
    ['juste posée contre la brique, sans y entrer', 50, 65],
  ])('rien quand la balle est %s', (_cas, x, y) => {
    expect(contact(balle(x, y), brique)).toBeNull()
  })

  it('dans un coin, c’est le cercle qui compte, pas le carré qui l’entoure', () => {
    // Le carré autour de la balle mord le coin de la brique, mais la balle ronde passe à côté.
    expect(contact(balle(-4, 36), brique)).toBeNull()
    // Un peu plus près, le cercle touche vraiment.
    expect(contact(balle(-3, 37), brique)).toEqual({ nx: 0, ny: -1, e: 2 })
  })
})

describe('le rebond sur une brique', () => {
  it('sort la balle de la brique et renverse sa vitesse le long de la normale', () => {
    const b = balle(50, 62, 30, -100)
    reflechir(b, { nx: 0, ny: 1, e: 3 })
    expect(b).toMatchObject({ x: 50, y: 65, vx: 30, vy: 100 })
  })

  it('ne renverse rien si la balle s’éloignait déjà', () => {
    const b = balle(50, 62, 30, 100)
    reflechir(b, { nx: 0, ny: 1, e: 3 })
    expect(b).toMatchObject({ y: 65, vx: 30, vy: 100 })
  })

  it('sur un côté, c’est la vitesse horizontale qui se renverse', () => {
    const b = balle(-3, 50, 80, -60)
    reflechir(b, { nx: -1, ny: 0, e: 2 })
    expect(b).toMatchObject({ x: -5, y: 50, vx: -80, vy: -60 })
  })
})

describe('la vitesse de la balle', () => {
  it('est ramenée à la bonne allure sans changer de direction', () => {
    const b = balle(0, 0, 3, -4)
    regler(b, 100)
    expect(b.vx).toBeCloseTo(60, 9)
    expect(b.vy).toBeCloseTo(-80, 9)
  })

  it.each([
    ['vers le haut', 10, -0.1, 1, -1],
    ['vers le bas', -10, 0.1, -1, 1],
    ['à plat, sans aucune pente', 10, 0, 1, 1],
  ])('une balle presque horizontale (%s) retrouve une pente minimale, dans le même sens', (_cas, vx, vy, sensX, sensY) => {
    const b = balle(0, 0, vx, vy)
    regler(b, 200)
    expect(b.vy).toBeCloseTo(sensY * PENTE_MIN * 200, 9)
    expect(Math.sign(b.vx)).toBe(sensX)
    expect(allure(b)).toBeCloseTo(200, 9)
  })

  it('une balle arrêtée repart droit vers le haut', () => {
    const b = balle(0, 0)
    regler(b, 150)
    expect(b.vx).toBeCloseTo(0, 9)
    expect(b.vy).toBe(-150)
  })
})

describe('le renvoi de la raquette', () => {
  // Une raquette de 80 de large, centrée en 200.
  const renvoyer = (x: number) => {
    const b = balle(x, 500, 40, 300)
    renvoi(b, 200, 80, 400)
    return b
  }

  it('au centre, la balle repart tout droit', () => {
    const b = renvoyer(200)
    expect(b.vx).toBeCloseTo(0, 9)
    expect(b.vy).toBe(-400)
  })

  it.each([
    ['droit', 240, 1],
    ['gauche', 160, -1],
    ['droit, même touchée au-delà', 300, 1],
    ['gauche, même touchée au-delà', 100, -1],
  ])('au bord %s, elle part à l’angle maximal', (_bord, x, sens) => {
    const b = renvoyer(x)
    expect(b.vx).toBeCloseTo(sens * Math.sin(ANGLE_MAX) * 400, 9)
    expect(b.vy).toBeCloseTo(-Math.cos(ANGLE_MAX) * 400, 9)
  })

  it('entre les deux, l’angle grandit avec l’écart au centre : c’est ce qui permet de viser', () => {
    const [peu, beaucoup] = [renvoyer(210), renvoyer(230)]
    expect(peu.vx).toBeGreaterThan(0)
    expect(beaucoup.vx).toBeGreaterThan(peu.vx)
    expect(allure(beaucoup)).toBeCloseTo(400, 9)
    expect(beaucoup.vy).toBeLessThan(0)
  })
})

describe('les murs', () => {
  it.each([
    ['gauche', balle(2, 50, -70, 20), { x: 5, y: 50, vx: 70, vy: 20 }],
    ['droit', balle(98, 50, 70, 20), { x: 95, y: 50, vx: -70, vy: 20 }],
    ['du haut', balle(50, 1, 70, -20), { x: 50, y: 5, vx: 70, vy: 20 }],
    ['gauche et du haut à la fois', balle(1, 2, -70, -20), { x: 5, y: 5, vx: 70, vy: 20 }],
  ])('le mur %s renvoie la balle vers le terrain', (_mur, b, attendu) => {
    expect(murs(b, 100)).toBe(true)
    expect(b).toMatchObject(attendu)
  })

  it('loin des murs, rien ne change', () => {
    const b = balle(50, 50, -70, -20)
    expect(murs(b, 100)).toBe(false)
    expect(b).toMatchObject({ x: 50, y: 50, vx: -70, vy: -20 })
  })

  it('il n’y a pas de mur en bas : la balle peut tomber', () => {
    const b = balle(50, 5000, 0, 300)
    expect(murs(b, 100)).toBe(false)
    expect(b.vy).toBe(300)
  })
})

describe('les petits pas d’une image', () => {
  it('au moins un, même à l’arrêt', () => {
    expect(sousPas(0, 1 / 60, 5)).toBe(1)
  })

  it.each([100, 438, 728, 2000])('à %i px/s, la balle n’avance jamais de plus des deux tiers de son rayon d’un coup', (vitesse) => {
    const pas = sousPas(vitesse, 1 / 60, 5)
    expect(Number.isInteger(pas)).toBe(true)
    expect(vitesse / 60 / pas).toBeLessThanOrEqual(5 * 0.66 + 1e-9)
  })

  it('plus la balle va vite, ou plus elle est petite, plus il en faut', () => {
    expect(sousPas(2000, 1 / 60, 5)).toBeGreaterThan(sousPas(438, 1 / 60, 5))
    expect(sousPas(438, 1 / 60, 2)).toBeGreaterThan(sousPas(438, 1 / 60, 5))
  })
})
