import { describe, expect, it } from 'vitest'
import {
  BALLES_MAX,
  DUREE_RALENTI,
  EMBALLEMENT,
  GEL,
  RAPPEL,
  TENUE,
  VIES,
  avancer,
  creerPartie,
  emballe,
  type Bonus,
  type Brique,
  type Commande,
  type Evenement,
  type Genre,
  type Options,
  type Partie,
  type TypeEvenement,
} from './partie'
import { points } from './score'

// Un petit terrain de 400 sur 600, des pas de 1/120 s, et des niveaux de quelques briques posées à la main.
const DT = 1 / 120
const L = 400
const H = 600
const REPOS: Commande = { cible: null, axe: 0, lancer: false }
// La raquette posée sous l'abscisse x (la souris).
const sous = (x: number): Commande => ({ cible: x, axe: 0, lancer: false })
const touches = (axe: number): Commande => ({ cible: null, axe, lancer: false })

const PV: Record<Genre, number> = { mot: 1, point: 1, bouton: 2, date: 3 }

// Une brique de 60 sur 14, son coin en haut à gauche en (x, y).
function brique(genre: Genre, x: number, y: number, patch: Partial<Brique> = {}): Brique {
  const pv = patch.pv ?? PV[genre]
  return { genre, texte: genre, style: 0, monte: 10, x, y, l: 60, h: 14, px: x, py: y, pl: 60, ph: 14, pv, pvMax: pv, vivante: true, retour: 0, chute: 0, pop: 1, bonus: null, ...patch }
}
// Une date rangée dans un coin, loin de tout ce que les tests visent.
const dateAuLoin = () => brique('date', 10, 10)
const milieu = (b: Brique) => ({ x: b.x + b.l / 2, y: b.y + b.h / 2 })

// La pièce maîtresse est la première date du niveau (aucune : -1).
const partie = (briques: Brique[], options: Options = {}, largeur = L) =>
  creerPartie(
    briques,
    briques.findIndex((b) => b.genre === 'date'),
    largeur,
    H,
    options,
  )

// Lance la balle, puis la pose en (x, y), filant dans la direction (dx, dy) à la vitesse de la partie.
function tirer(p: Partie, x: number, y: number, dx: number, dy: number) {
  avancer(p, DT, { ...REPOS, lancer: true })
  const norme = Math.hypot(dx, dy)
  return Object.assign(p.balles[0], { x, y, vx: (dx / norme) * p.vitesse, vy: (dy / norme) * p.vitesse })
}

// Fait vivre la partie pendant `secondes` et renvoie tout ce qui s'est passé, dans l'ordre.
function tourner(p: Partie, secondes: number, cmd: Commande = REPOS) {
  const vus: Evenement[] = []
  for (let t = 0; t < secondes - 1e-9; t += DT) vus.push(...avancer(p, DT, cmd))
  return vus
}

// Fait vivre la partie jusqu'au premier événement de ce type, et le renvoie.
function jusqua(p: Partie, type: TypeEvenement, limite = 5, cmd: Commande = REPOS) {
  for (let t = 0; t < limite; t += DT) {
    const trouve = avancer(p, DT, cmd).find((e) => e.type === type)
    if (trouve) return trouve
  }
  throw new Error(`aucun événement « ${type} » en ${limite} s`)
}

const types = (evenements: Evenement[]) => evenements.map((e) => e.type)
const allure = (b: { vx: number; vy: number }) => Math.hypot(b.vx, b.vy)

// Un niveau d'une seule cible, la balle juste dessous qui monte droit dessus.
function viser(cible: Brique, options: Options = {}) {
  const p = partie(cible.genre === 'date' ? [cible] : [dateAuLoin(), cible], options)
  tirer(p, cible.x + cible.l / 2, cible.y + cible.h + 26, 0, -1)
  return p
}

describe('le service', () => {
  it('pose une balle sur la raquette ; tout est plus petit et plus lent sur un terrain étroit', () => {
    const etroit = partie([])
    const large = partie([], {}, 1000)
    expect(etroit).toMatchObject({ phase: 'service', vies: VIES, score: 0, serie: 0, ox: 0, pause: false })
    expect(etroit.balles).toHaveLength(1)
    expect(etroit.balles[0]).toMatchObject({ x: etroit.raquette.x, y: etroit.raquette.y - etroit.balles[0].r, vx: 0, vy: 0 })
    expect(etroit.raquette.x).toBe(L / 2)
    expect(etroit.balles[0].r).toBeLessThan(large.balles[0].r)
    expect(etroit.raquette.l).toBeLessThan(large.raquette.l)
    expect(etroit.vitesse).toBeLessThan(large.vitesse)
    expect(etroit.bas).toBeGreaterThan(etroit.raquette.y + etroit.raquette.h)
  })

  it('retient ses réglages : le décalage du terrain et le délai de retour des mots', () => {
    expect(partie([], { ox: 37, delaiRetour: 4 })).toMatchObject({ ox: 37, delaiRetour: 4 })
    expect(partie([]).delaiRetour).toBeGreaterThan(0)
  })

  it('la balle suit la raquette jusqu’au lancer, puis part vers le haut, légèrement de biais', () => {
    const p = partie([])
    expect(avancer(p, DT, sous(120))).toHaveLength(0)
    expect(p.balles[0]).toMatchObject({ x: 120, y: p.raquette.y - p.balles[0].r })
    expect(p.phase).toBe('service')

    const [lance] = avancer(p, DT, { ...sous(120), lancer: true })
    expect(lance).toMatchObject({ type: 'lance', x: 120 })
    expect(p.phase).toBe('jeu')
    const b = p.balles[0]
    expect(allure(b)).toBeCloseTo(p.vitesse, 6)
    expect(b.vy).toBeLessThan(0)
    expect(Math.abs(b.vx)).toBeLessThan(0.5 * p.vitesse)
    expect(b.choc).toBe(0)
  })

  it('le départ dépend de la graine : la même le rejoue, une autre le change', () => {
    const depart = (graine: number) => {
      const p = partie([], { graine })
      avancer(p, DT, { ...REPOS, lancer: true })
      return p.balles[0].vx
    }
    expect(depart(1)).toBe(depart(1))
    expect(depart(1)).not.toBe(depart(2))
  })
})

describe('la raquette', () => {
  it('suit les touches et s’arrête aux murs', () => {
    const p = partie([])
    const { l } = p.raquette
    avancer(p, 0.1, touches(1))
    expect(p.raquette.x).toBeGreaterThan(L / 2 + 30)
    expect(p.raquette.ecrase).toBeCloseTo(1.1, 9)
    tourner(p, 1.5, touches(-1))
    expect(p.raquette.x).toBe(l / 2)
    tourner(p, 1.5, touches(1))
    expect(p.raquette.x).toBe(L - l / 2)
  })

  it('va plus vite sur un terrain large', () => {
    const [etroit, large] = [partie([]), partie([], {}, 1000)]
    avancer(etroit, 0.1, touches(1))
    avancer(large, 0.1, touches(1))
    expect(large.raquette.x - 500).toBeGreaterThan(etroit.raquette.x - L / 2)
  })

  it.each([
    [150, 150],
    [-50, 42],
    [10000, L - 42],
  ])('se pose sous le pointeur (%i) sans sortir du terrain', (cible, attendu) => {
    const p = partie([])
    avancer(p, DT, sous(cible))
    expect(p.raquette.l).toBe(84)
    expect(p.raquette.x).toBe(attendu)
  })

  it('renvoie la balle vers le haut, du côté où elle l’a touchée, et s’écrase sous le choc', () => {
    const p = partie([dateAuLoin()])
    tirer(p, 220, 480, 0, 1)
    const e = jusqua(p, 'raquette', 1)
    const b = p.balles[0]
    expect(b.vy).toBeLessThan(0)
    expect(b.vx).toBeGreaterThan(0)
    expect(allure(b)).toBeCloseTo(p.vitesse, 6)
    expect(e.y).toBe(p.raquette.y - b.r)
    expect(p.raquette.ecrase).toBe(0)
    expect(b.choc).toBe(0)
  })
})

describe('les murs', () => {
  it('renvoient la balle dans le terrain', () => {
    const p = partie([dateAuLoin()])
    const b = tirer(p, 30, 300, -0.8, -0.6)
    const e = jusqua(p, 'mur', 1)
    expect(e.x).toBe(b.r)
    expect(b.vx).toBeGreaterThan(0)
    expect(b.vy).toBeLessThan(0)
  })
})

describe('un mot qui casse', () => {
  it('rapporte ses points, ouvre une série et reviendra tant que la date tient', () => {
    const mot = brique('mot', 170, 300)
    const p = viser(mot)
    const e = jusqua(p, 'casse')
    expect(e).toMatchObject({ n: 1, ...milieu(mot) })
    expect(e.brique).toBe(mot)
    expect(mot).toMatchObject({ vivante: false, pv: 0, pop: 0, retour: p.delaiRetour })
    expect(p).toMatchObject({ score: points('mot', 1), serie: 1, serieMax: 1, cassees: 1, tenue: TENUE, gel: GEL })
    // La balle a rebondi : elle redescend.
    expect(p.balles[0].vy).toBeGreaterThan(0)
    expect(p.balles[0].choc).toBe(0)
  })

  it('gèle la partie un court instant, pour que le choc se sente', () => {
    const mot = brique('mot', 170, 300)
    const p = viser(mot)
    jusqua(p, 'casse')
    const b = p.balles[0]
    const fige = { x: b.x, y: b.y, temps: p.temps }

    expect(avancer(p, DT, sous(60))).toHaveLength(0)
    expect(b).toMatchObject({ x: fige.x, y: fige.y })
    expect(p.temps).toBe(fige.temps)
    expect(p.raquette.x).toBe(L / 2)
    expect(p.gel).toBeCloseTo(GEL - DT, 9)
    // Seul le rebond dessiné des briques continue de vivre.
    expect(mot.pop).toBeCloseTo(DT, 9)

    tourner(p, GEL + 2 * DT)
    expect(b.y).toBeGreaterThan(fige.y)
    expect(p.temps).toBeGreaterThan(fige.temps)
  })

  it('revient entier quand son délai est écoulé, et l’annonce', () => {
    const mot = brique('mot', 170, 300)
    const p = viser(mot, { delaiRetour: 0.5 })
    jusqua(p, 'casse')
    const e = jusqua(p, 'reforme', 2, sous(200))
    expect(e.brique).toBe(mot)
    expect(e).toMatchObject(milieu(mot))
    expect(mot).toMatchObject({ vivante: true, pv: mot.pvMax, retour: 0, pop: 0 })
  })

  it('attend que la balle soit passée : il ne se reforme jamais sur elle', () => {
    const mot = brique('mot', 170, 300, { vivante: false, retour: DT / 2 })
    const p = partie([dateAuLoin(), mot])
    tirer(p, 200, 307, 0, -1)
    expect(types(tourner(p, DT))).not.toContain('reforme')
    expect(mot.vivante).toBe(false)
    expect(mot.retour).toBeGreaterThan(0)
    // La balle s'éloigne : le mot revient un quart de seconde plus tard.
    expect(jusqua(p, 'reforme', 1).brique).toBe(mot)
    expect(mot.vivante).toBe(true)
  })

  it.each([
    ['un point de la frise', () => [dateAuLoin(), brique('point', 170, 300)]],
    ['un mot quand la page n’a pas de date', () => [brique('mot', 170, 300)]],
  ])('%s, lui, ne revient pas', (_nom, niveau) => {
    const briques = niveau()
    const cible = briques[briques.length - 1]
    const p = partie(briques, { delaiRetour: 0.2 })
    tirer(p, 200, 340, 0, -1)
    expect(jusqua(p, 'casse').brique).toBe(cible)
    expect(p.score).toBe(points(cible.genre, 1))
    expect(cible.retour).toBe(0)
    expect(types(tourner(p, 0.6, sous(200)))).not.toContain('reforme')
    expect(cible.vivante).toBe(false)
  })
})

describe('un bouton', () => {
  it('résiste au premier coup, casse au second, et son bonus tombe jusqu’à la raquette', () => {
    const bouton = brique('bouton', 170, 300, { bonus: 'ancre' })
    const p = viser(bouton)

    const fissure = jusqua(p, 'fissure')
    expect(fissure.brique).toBe(bouton)
    expect(fissure.n).toBe(1)
    expect(bouton).toMatchObject({ vivante: true, pv: 1, pop: 0 })
    expect(p).toMatchObject({ score: 0, serie: 0, cassees: 0, gel: GEL / 2 })
    expect(p.balles[0].vy).toBeGreaterThan(0)

    const casse = jusqua(p, 'casse', 5, sous(200))
    expect(casse.brique).toBe(bouton)
    expect(p.score).toBe(points('bouton', 1))
    expect(p.capsules).toEqual([{ ...milieu(bouton), genre: 'ancre' }])
    expect(bouton).toMatchObject({ vivante: false, retour: 0 })

    const bonus = jusqua(p, 'bonus', 3, sous(200))
    expect(bonus.bonus).toBe('ancre')
    expect(p.capsules).toHaveLength(0)
    expect(p.filet).toBe(true)
    expect(p.score).toBe(points('bouton', 1) + 25)
  })
})

describe('les bonus du musée', () => {
  // Une partie en cours, la balle en plein vol, et une capsule juste au-dessus de la raquette.
  function avecCapsule(genre: Bonus, x = L / 2) {
    const p = partie([dateAuLoin()])
    tirer(p, 200, 300, 0, -1)
    p.capsules.push({ x, y: p.raquette.y - 12, genre })
    return p
  }
  // La distance que la balle parcourt en un pas.
  function unPas(p: Partie) {
    const depart = p.balles[0].y
    avancer(p, DT, REPOS)
    return Math.abs(p.balles[0].y - depart)
  }

  it('éclats : chaque balle se fend en trois, sans jamais dépasser le maximum', () => {
    const p = avecCapsule('eclats')
    for (const attendu of [3, 9, 27].map((n) => Math.min(BALLES_MAX, n))) {
      expect(jusqua(p, 'bonus', 1).bonus).toBe('eclats')
      expect(p.balles).toHaveLength(attendu)
      p.capsules.push({ x: p.raquette.x, y: p.raquette.y - 12, genre: 'eclats' })
    }
    for (const b of p.balles) expect(allure(b)).toBeCloseTo(p.vitesse, 6)
    // Les éclats partent en éventail : pas deux balles dans la même direction.
    expect(new Set(p.balles.map((b) => Math.round(b.vx))).size).toBeGreaterThanOrEqual(3)
    expect(p.score).toBe(75)
  })

  it('ralenti : le temps ralentit pour la balle, puis reprend', () => {
    const p = avecCapsule('ralenti')
    const normal = unPas(p)
    jusqua(p, 'bonus', 1)
    expect(p.ralenti).toBe(DUREE_RALENTI)
    expect(unPas(p)).toBeLessThan(normal * 0.8)
    expect(p.ralenti).toBeCloseTo(DUREE_RALENTI - DT, 9)

    p.ralenti = DT / 2
    avancer(p, DT, REPOS)
    expect(p.ralenti).toBe(0)
    expect(unPas(p)).toBeCloseTo(normal, 6)
  })

  it('ancre : un filet retient la balle une fois, pas deux', () => {
    const p = avecCapsule('ancre')
    jusqua(p, 'bonus', 1)
    expect(p.filet).toBe(true)

    // La balle tombe loin de la raquette.
    const b = Object.assign(p.balles[0], { x: 300, y: 500, vx: 0, vy: p.vitesse })
    const filet = jusqua(p, 'filet', 1)
    expect(filet.y).toBe(p.bas - b.r)
    expect(p.filet).toBe(false)
    expect(b.vy).toBeLessThan(0)

    // Elle remonte, rebondit en haut, retombe : cette fois plus rien ne la retient.
    const suite = tourner(p, 3.5)
    expect(types(suite)).toEqual(['mur', 'perdue'])
    expect(p.vies).toBe(VIES - 1)
  })

  it('une capsule manquée tombe sans rien donner', () => {
    const p = avecCapsule('eclats', 380)
    expect(types(tourner(p, 0.5))).not.toContain('bonus')
    expect(p.capsules).toHaveLength(0)
    expect(p.balles).toHaveLength(1)
    expect(p.score).toBe(0)
  })
})

describe('la date, pièce maîtresse', () => {
  const loinDe = (date: Brique) => (b: Brique) => Math.hypot(milieu(b).x - milieu(date).x, milieu(b).y - milieu(date).y)

  it('se défend : chaque coup rappelle les mots cassés les plus proches et emballe un peu la balle', () => {
    const date = brique('date', 170, 100)
    const casse = { vivante: false, retour: 5 }
    const mots = [brique('mot', 20, 400, casse), brique('mot', 300, 300, casse), brique('mot', 20, 200, casse), brique('mot', 20, 100, casse), brique('mot', 300, 100, casse)]
    // Celui-ci revenait déjà : la date n'a pas à le rappeler.
    const presque = brique('mot', 300, 160, { vivante: false, retour: 0.3 })
    const p = partie([date, ...mots, presque])
    const vitesse = p.vitesse
    tirer(p, 200, 140, 0, -1)

    const e = jusqua(p, 'fissure')
    expect(e.brique).toBe(date)
    expect(e.n).toBe(date.pvMax - 1)
    expect(date.vivante).toBe(true)
    expect(p.vitesse).toBeGreaterThan(vitesse)
    expect(p.score).toBe(0)

    const parDistance = [...mots].sort((a, b) => loinDe(date)(a) - loinDe(date)(b))
    const rappeles = parDistance.slice(0, RAPPEL)
    const delais = rappeles.map((b) => b.retour)
    expect(Math.max(...delais)).toBeLessThan(0.5)
    // Du plus proche au plus lointain, l'un après l'autre.
    expect([...delais].sort((a, b) => a - b)).toEqual(delais)
    expect(new Set(delais).size).toBe(delais.length)
    for (const b of parDistance.slice(RAPPEL)) expect(b.retour).toBeGreaterThan(4)
    expect(presque.retour).toBeLessThan(0.3)

    // Ils reviennent aussitôt, dans cet ordre (celui qui revenait déjà s'intercale à son heure).
    const revenus = tourner(p, 0.6, sous(200))
      .filter((r) => r.type === 'reforme' && r.brique !== presque)
      .map((r) => r.brique)
    expect(revenus).toEqual(rappeles)
    expect(presque.vivante).toBe(true)
  })

  it('cède : tout ce qui tient encore s’effondre en chaîne, du plus proche au plus lointain, et la partie est gagnée', () => {
    const date = brique('date', 170, 100, { pv: 1 })
    const pres = brique('mot', 20, 100)
    const bouton = brique('bouton', 20, 300, { bonus: 'eclats' })
    const loin = brique('mot', 300, 400)
    const enAttente = brique('mot', 300, 100, { vivante: false, retour: 5 })
    // L'ordre du niveau n'est pas celui des distances : c'est bien la distance qui décide.
    const p = partie([loin, date, bouton, enAttente, pres])
    tirer(p, 200, 140, 0, -1)
    p.capsules.push({ x: 380, y: 50, genre: 'ancre' })

    const e = jusqua(p, 'effondrement')
    expect(e.brique).toBe(date)
    expect(p).toMatchObject({ phase: 'cascade', gel: GEL * 3, score: points('date', 1), serie: 1, vies: VIES })
    expect(p.balles).toHaveLength(0)
    expect(p.capsules).toHaveLength(0)
    expect(enAttente.retour).toBe(0)
    expect(pres.chute).toBeLessThan(bouton.chute)
    expect(bouton.chute).toBeLessThan(loin.chute)

    const suite = tourner(p, 1.5, sous(100))
    expect(suite.filter((c) => c.type === 'casse').map((c) => c.brique)).toEqual([pres, bouton, loin])
    expect(types(suite)).not.toContain('perdue')
    const fin = suite[suite.length - 1]
    expect(fin.type).toBe('gagne')
    expect(fin.n).toBe(p.score)
    // La série grimpe encore pour la musique, mais le record reste celui du joueur ; pas de bonus dans la chute.
    expect(p).toMatchObject({ phase: 'gagne', score: points('date', 1) + 15, cassees: 4, serie: 4, serieMax: 1, vies: VIES })
    expect(p.capsules).toHaveLength(0)
    expect(enAttente.vivante).toBe(false)
    // La raquette, elle, a continué de bouger pendant la chute.
    expect(p.raquette.x).toBe(100)

    // Une partie gagnée ne bouge plus.
    expect(avancer(p, DT, { cible: 300, axe: 0, lancer: true })).toHaveLength(0)
    expect(p.raquette.x).toBe(100)
  })

  // Avec plusieurs balles (après des éclats), celle qui fait céder la date n'est pas forcément la dernière que la
  // boucle fait voler : l'effondrement vide `p.balles`, et la boucle doit s'arrêter là.
  it('cède sous n’importe quelle balle, même quand ce n’est pas la première', () => {
    const date = brique('date', 170, 100, { pv: 1 })
    const p = partie([date])
    tirer(p, 100, 400, 0, -1)
    p.balles.push({ ...p.balles[0], x: 200, y: 140 })
    expect(types(tourner(p, 0.2))).toContain('effondrement')
    expect(p.phase).toBe('cascade')
  })
})

describe('une balle perdue', () => {
  it('coûte une vie et remet une balle sur la raquette ; la dernière termine la partie', () => {
    const p = partie([dateAuLoin()])
    for (let reste = VIES - 1; reste >= 0; reste--) {
      tirer(p, 300, 500, 0, 1)
      Object.assign(p, { ralenti: 5, serie: 3, tenue: TENUE })
      const e = jusqua(p, 'perdue', 1)
      expect(e).toMatchObject({ n: reste, x: p.raquette.x, y: p.bas })
      expect(p).toMatchObject({ vies: reste, serie: 0, phase: reste > 0 ? 'service' : 'perdu' })
    }
    expect(types(p.evenements)).toEqual(['perdue', 'perdu'])
    expect(p.evenements[1].n).toBe(p.score)
    expect(p.balles).toHaveLength(0)
    // Une partie perdue ne bouge plus.
    expect(avancer(p, DT, { ...REPOS, lancer: true })).toHaveLength(0)
    expect(p.phase).toBe('perdu')
  })

  it('la balle suivante attend sur la raquette, et le ralenti est oublié', () => {
    const p = partie([dateAuLoin()])
    tirer(p, 300, 500, 0, 1)
    p.ralenti = 5
    jusqua(p, 'perdue', 1)
    expect(p.ralenti).toBe(0)
    expect(p.balles).toHaveLength(1)
    expect(p.balles[0]).toMatchObject({ x: p.raquette.x, y: p.raquette.y - p.balles[0].r, vx: 0, vy: 0 })
  })

  it('avec plusieurs balles, en perdre une ne coûte rien', () => {
    const p = partie([dateAuLoin()])
    tirer(p, 200, 300, 0, -1)
    p.balles.push({ ...p.balles[0], x: 300, y: 500, vy: p.vitesse })
    expect(types(tourner(p, 0.3))).not.toContain('perdue')
    expect(p.balles).toHaveLength(1)
    expect(p).toMatchObject({ vies: VIES, phase: 'jeu' })
  })
})

describe('la série', () => {
  it('retombe si aucune brique ne casse pendant le temps imparti', () => {
    const p = viser(brique('mot', 170, 300))
    jusqua(p, 'casse')
    const debut = p.temps
    const e = jusqua(p, 'retombe', TENUE + 1, sous(200))
    expect(e).toMatchObject({ x: p.raquette.x, y: p.raquette.y })
    expect(p).toMatchObject({ serie: 0, serieMax: 1 })
    expect(p.temps - debut).toBeGreaterThan(TENUE - 2 * DT)
    expect(p.temps - debut).toBeLessThan(TENUE + 2 * DT)
    // Une fois retombée, elle ne retombe pas une seconde fois.
    expect(types(tourner(p, 0.5, sous(200)))).not.toContain('retombe')
  })

  it('tient quand les briques cassent coup sur coup, et chacune rapporte davantage', () => {
    const [bas, haut] = [brique('mot', 170, 300), brique('mot', 170, 270)]
    const p = partie([dateAuLoin(), bas, haut])
    tirer(p, 200, 340, 0, -1)
    expect(jusqua(p, 'casse').brique).toBe(bas)
    const e = jusqua(p, 'casse', TENUE, sous(200))
    expect(e.brique).toBe(haut)
    expect(e.n).toBe(2)
    expect(p).toMatchObject({ serie: 2, serieMax: 2, score: points('mot', 1) + points('mot', 2) })
  })
})

describe('l’oubli qui s’emballe', () => {
  // La plus courte série dont le multiplicateur fait traverser les mots.
  const SEUIL = 4 * (EMBALLEMENT - 1) + 1
  function emballee(cible: Brique) {
    const p = viser(cible)
    Object.assign(p, { serie: SEUIL, tenue: TENUE })
    return p
  }

  it('commence au multiplicateur prévu, pas avant', () => {
    expect(emballe({ serie: SEUIL - 1 })).toBe(false)
    expect(emballe({ serie: SEUIL })).toBe(true)
  })

  it.each(['mot', 'point'] as const)('la balle traverse un %s sans dévier, avec un gel plus court', (genre) => {
    const cible = brique(genre, 170, 300)
    const p = emballee(cible)
    const e = jusqua(p, 'casse')
    expect(e.brique).toBe(cible)
    expect(e.n).toBe(SEUIL + 1)
    expect(p.balles[0]).toMatchObject({ x: 200, vx: 0, vy: -p.vitesse })
    expect(p.gel).toBe(GEL / 4)
    expect(p.score).toBe(points(genre, SEUIL + 1))
  })

  it.each([
    ['un bouton', 'bouton', {}, 'fissure', GEL / 2],
    ['un bouton déjà fêlé', 'bouton', { pv: 1 }, 'casse', GEL],
    ['un mot qui résiste encore (souvenir ancré)', 'mot', { pv: 2 }, 'fissure', GEL / 2],
  ] as const)('mais rebondit toujours sur %s', (_nom, genre, patch, type, gel) => {
    const p = emballee(brique(genre, 170, 300, patch))
    jusqua(p, type)
    expect(p.balles[0].vy).toBeGreaterThan(0)
    expect(p.gel).toBe(gel)
  })

  it('et sur la date, qui encaisse', () => {
    const date = brique('date', 170, 300)
    const p = emballee(date)
    expect(jusqua(p, 'fissure').brique).toBe(date)
    expect(p.balles[0].vy).toBeGreaterThan(0)
    expect(date.pv).toBe(date.pvMax - 1)
  })
})

describe('la pause', () => {
  it('fige tout : ni la balle, ni la raquette, ni le temps', () => {
    const p = partie([dateAuLoin()])
    tirer(p, 200, 300, 0, -1)
    p.pause = true
    const photo = () => JSON.stringify({ balles: p.balles, raquette: p.raquette, temps: p.temps, briques: p.briques })
    const avant = photo()
    expect(avancer(p, 1, { cible: 10, axe: 1, lancer: true })).toHaveLength(0)
    expect(photo()).toBe(avant)
    p.pause = false
    avancer(p, DT, REPOS)
    expect(photo()).not.toBe(avant)
  })
})

describe('le mode calme (moins d’animations demandé)', () => {
  it('ralentit nettement la balle', () => {
    expect(partie([], { calme: true }).vitesse).toBeLessThan(partie([]).vitesse * 0.8)
    expect(partie([], { calme: true }).calme).toBe(true)
  })

  it.each([
    ['un mot casse', () => brique('mot', 170, 300), 'casse'],
    ['un bouton se fêle', () => brique('bouton', 170, 300), 'fissure'],
    ['la date cède', () => brique('date', 170, 300, { pv: 1 }), 'effondrement'],
  ] as const)('ne gèle jamais la partie quand %s', (_nom, cible, type) => {
    const p = viser(cible(), { calme: true })
    jusqua(p, type)
    expect(p.gel).toBe(0)
  })
})
