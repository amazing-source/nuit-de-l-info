import { describe, expect, it } from 'vitest'
import { aCasser, avancer, CHARGE_RAPPEL, creerPartie, DUREE_POUVOIR, TENUE, TRANSITION, VIES, VITESSE_RAQUETTE, type Evenement, type Partie } from './partie'
import { fabrique, memoire, niveau, REPOS } from './test/niveaux'

const L = 800
const H = 600

// Une partie d'une ou deux étapes : un cartel de `n` briques en haut à gauche, puis un cartel de deux.
function partie(etapes = 2, n = 5) {
  const niveaux = [() => niveau([{ memoire: memoire('a'), n, x: 100, y: 100 }]), () => niveau([{ memoire: memoire('b'), n: 2, x: 100, y: 100 }])]
  return creerPartie(L, H, etapes, fabrique(niveaux.slice(0, etapes)))
}

const types = (ev: Evenement[]) => ev.map((e) => e.type)
const lancer = (p: Partie) => avancer(p, 0.001, { ...REPOS, lancer: true })

// Place la sphère juste sous la brique k, lancée droit dessus.
function viser(p: Partie, k: number, balle = 0) {
  const br = p.niveau.briques[k]
  const b = p.balles[balle]
  Object.assign(b, { x: br.x + br.l / 2, y: br.y + br.h + b.r + 1, vx: 0, vy: -p.vitesse })
  return br
}

// Occupe la sphère loin des briques : elle va et vient d'un mur à l'autre.
const occuper = (p: Partie, y = 400) => Object.assign(p.balles[0], { x: 50, y, vx: p.vitesse, vy: 0 })

describe('le service', () => {
  it('pose une sphère sur le dispositif, qui le suit jusqu’au lancer', () => {
    const p = partie()
    expect(p).toMatchObject({ phase: 'service', vies: VIES, temps: 30, etape: 0 })
    expect(p.balles).toHaveLength(1)
    avancer(p, 0.016, { ...REPOS, cible: 200 })
    expect(p.raquette.x).toBe(200)
    expect(p.balles[0].x).toBe(200)
    const ev = lancer(p)
    expect(types(ev)).toEqual(['lance'])
    expect(p.phase).toBe('jeu')
    expect(p.balles[0].vy).toBeLessThan(0)
    expect(p.balles[0].vx).toBeGreaterThan(0)
  })

  it('déplace le dispositif aux flèches, sans le laisser sortir du terrain', () => {
    const p = partie()
    avancer(p, 0.1, { ...REPOS, axe: 1 })
    expect(p.raquette.x).toBeCloseTo(L / 2 + VITESSE_RAQUETTE * 0.1)
    avancer(p, 2, { ...REPOS, axe: 1 })
    expect(p.raquette.x).toBe(L - p.raquette.l / 2)
    avancer(p, 0.016, { ...REPOS, cible: -50 })
    expect(p.raquette.x).toBe(p.raquette.l / 2)
  })
})

describe('les briques', () => {
  it('une brique cassée compte, charge le rappel, et renvoie la sphère', () => {
    const p = partie()
    lancer(p)
    const br = viser(p, 0)
    const ev = avancer(p, 0.01, REPOS)
    expect(br.vivante).toBe(false)
    expect(types(ev)).toContain('casse')
    expect(p).toMatchObject({ score: 10, serie: 1, charge: 1, cassees: 1 })
    expect(p.niveau.cartels[0].restantes).toBe(4)
    expect(p.balles[0].vy).toBeGreaterThan(0)
  })

  it('la série multiplie les points, puis retombe après trois secondes sans casse', () => {
    const p = partie(1, 10)
    lancer(p)
    for (let k = 0; k < 5; k++) {
      viser(p, k)
      avancer(p, 0.01, REPOS)
    }
    // Quatre briques à 10, la cinquième à 20 : le multiplicateur passe à 2.
    expect(p.score).toBe(60)
    expect(p.serieMax).toBe(5)
    occuper(p)
    avancer(p, TENUE + 0.1, REPOS)
    expect(p.serie).toBe(0)
  })

  it('une capsule toutes les quatre briques, dans l’ordre du jeu de Marie', () => {
    const p = partie(1, 20)
    lancer(p)
    for (let k = 0; k < 8; k++) {
      viser(p, k)
      avancer(p, 0.01, REPOS)
    }
    expect(p.capsules.map((c) => c.pouvoir)).toEqual(['multi', 'large'])
  })
})

describe('les capsules', () => {
  it('multiballe, plateforme élargie, ralenti, puis une sphère qui casse sans rebondir', () => {
    const p = partie(1, 20)
    lancer(p)
    occuper(p, 300)
    const r = p.raquette
    p.capsules.push({ x: r.x, y: r.y - 2, pouvoir: 'multi' })
    expect(types(avancer(p, 0.001, REPOS))).toContain('pouvoir')
    expect(p.balles).toHaveLength(3)
    expect(p.capsules).toHaveLength(0)
    for (const pouvoir of ['large', 'lent', 'traverse'] as const) {
      p.capsules.push({ x: r.x, y: r.y - 2, pouvoir })
      avancer(p, 0.001, REPOS)
      expect(p.pouvoirs[pouvoir]).toBe(DUREE_POUVOIR)
    }
    avancer(p, 0.001, REPOS)
    expect(p.raquette.l).toBeCloseTo(p.raquette.base * 1.6)
    p.balles.length = 1
    const br = viser(p, 0)
    avancer(p, 0.01, REPOS)
    expect(br.vivante).toBe(false)
    expect(p.balles[0].vy).toBeLessThan(0)
    expect(p.score).toBe(4 * 25 + 10)
  })

  it('le ralenti fait avancer les sphères à 60 %', () => {
    const p = partie(1, 20)
    lancer(p)
    occuper(p, 300)
    p.pouvoirs.lent = 5
    avancer(p, 0.1, REPOS)
    expect(p.balles[0].x).toBeCloseTo(50 + p.vitesse * 0.1 * 0.6)
  })

  it('une capsule manquée sort du terrain sans effet', () => {
    const p = partie(1, 20)
    lancer(p)
    occuper(p, 300)
    p.capsules.push({ x: 10, y: H - 5, pouvoir: 'large' })
    avancer(p, 0.2, REPOS)
    expect(p.capsules).toHaveLength(0)
    expect(p.pouvoirs.large).toBe(0)
  })
})

describe('les souvenirs et les étapes', () => {
  it('un souvenir se libère aux quatre cinquièmes de ses briques, en comptant juste', () => {
    expect([1, 3, 5, 10, 19].map(aCasser)).toEqual([1, 3, 4, 8, 16])
  })

  it('libère un souvenir aux quatre cinquièmes, répare le reste, et finit l’étape avec un bonus de temps', () => {
    const p = partie(2, 5)
    lancer(p)
    for (let k = 0; k < 3; k++) {
      viser(p, k)
      avancer(p, 0.01, REPOS)
    }
    expect(p.niveau.cartels[0].libere).toBe(false)
    viser(p, 3)
    const ev = avancer(p, 0.01, REPOS)
    expect(types(ev)).toEqual(expect.arrayContaining(['casse', 'libere', 'etape']))
    expect(ev.find((e) => e.type === 'libere')?.memoire?.id).toBe('a')
    expect(p.niveau.briques.every((b) => !b.vivante)).toBe(true)
    expect(p.liberes.map((m) => m.id)).toEqual(['a'])
    expect(p.phase).toBe('transition')
    expect(p.balles).toHaveLength(0)
    // 4 briques à 10, 100 pour le souvenir, et 5 points par seconde restante (30 s, arrondies au-dessus).
    expect(ev.find((e) => e.type === 'etape')?.n).toBe(150)
    expect(p.score).toBe(40 + 100 + 150)
    avancer(p, TRANSITION / 2, REPOS)
    expect(p.phase).toBe('transition')
    avancer(p, TRANSITION, REPOS)
    expect(p).toMatchObject({ etape: 1, phase: 'service', temps: 30 })
    expect(p.niveau.cartels[0].memoire.id).toBe('b')
  })

  it('après la dernière étape, le rail arrive au terminus et la partie s’arrête', () => {
    const p = partie(1, 5)
    lancer(p)
    for (let k = 0; k < 4; k++) {
      viser(p, k)
      avancer(p, 0.01, REPOS)
    }
    expect(types(avancer(p, TRANSITION + 0.01, REPOS))).toEqual(['gagne'])
    expect(p.phase).toBe('gagne')
    expect(avancer(p, 0.1, { ...REPOS, lancer: true })).toHaveLength(0)
  })

  it('le chrono à zéro finit l’étape sans bonus ; le souvenir non libéré reste corrompu', () => {
    const p = partie(2, 5)
    lancer(p)
    occuper(p)
    p.temps = 0.005
    const ev = avancer(p, 0.01, REPOS)
    expect(ev.find((e) => e.type === 'etape')?.n).toBe(0)
    expect(p.manques.map((m) => m.id)).toEqual(['a'])
  })

  it('avec plusieurs sphères, celle qui finit l’étape arrête la boucle, sans sphère fantôme', () => {
    const p = partie(2, 5)
    lancer(p)
    for (let k = 0; k < 3; k++) {
      viser(p, k)
      avancer(p, 0.01, REPOS)
    }
    p.balles.push({ ...p.balles[0] })
    viser(p, 3, 1)
    occuper(p)
    expect(() => avancer(p, 0.01, REPOS)).not.toThrow()
    expect(p.phase).toBe('transition')
  })
})

describe('les vies, le rappel, les rebonds, la pause', () => {
  it('une sphère perdue coûte une vie ; la dernière termine la partie', () => {
    const p = partie(2, 5)
    for (let reste = VIES - 1; reste >= 0; reste--) {
      lancer(p)
      Object.assign(p.balles[0], { x: 300, y: H + 50, vx: 0, vy: p.vitesse })
      const ev = avancer(p, 0.01, REPOS)
      expect(types(ev)).toContain('perdue')
      expect(p.vies).toBe(reste)
      expect(p.phase).toBe(reste > 0 ? 'service' : 'perdu')
    }
    expect(p.manques.map((m) => m.id)).toEqual(['a'])
    expect(avancer(p, 0.1, REPOS)).toHaveLength(0)
  })

  it('le rappel ramène les sphères au-dessus du dispositif, seulement charge pleine', () => {
    const p = partie(1, 20)
    lancer(p)
    occuper(p, 300)
    expect(types(avancer(p, 0.001, { ...REPOS, rappel: true }))).not.toContain('rappel')
    p.charge = CHARGE_RAPPEL
    const ev = avancer(p, 0.001, { ...REPOS, rappel: true })
    expect(types(ev)).toContain('rappel')
    expect(p.charge).toBe(0)
    expect(p.balles[0].vy).toBeLessThan(0)
    expect(Math.abs(p.balles[0].x - p.raquette.x)).toBeLessThan(20)
  })

  it('rebondit sur les murs et sur le dispositif', () => {
    const p = partie(1, 20)
    lancer(p)
    Object.assign(p.balles[0], { x: 9, y: 300, vx: -p.vitesse, vy: 0 })
    expect(types(avancer(p, 0.01, REPOS))).toContain('mur')
    const r = p.raquette
    Object.assign(p.balles[0], { x: r.x, y: r.y - p.balles[0].r - 1, vx: 0, vy: p.vitesse })
    expect(types(avancer(p, 0.01, REPOS))).toContain('raquette')
    expect(p.balles[0].vy).toBeLessThan(0)
  })

  it('la pause fige tout', () => {
    const p = partie()
    lancer(p)
    p.pause = true
    const avant = { ...p.balles[0] }
    expect(avancer(p, 1, { ...REPOS, axe: 1 })).toHaveLength(0)
    expect(p.balles[0]).toEqual(avant)
  })
})
