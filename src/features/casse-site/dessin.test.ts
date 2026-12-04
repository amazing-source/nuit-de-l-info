import { describe, expect, it } from 'vitest'
import { amplitude, animer, ANNONCE, arrivee, creerEffets, dessiner, DUREE_FLOTTANT, eclats, flotter, NOMS, PARTICULES_MAX, secouer } from './dessin'
import { construire, mesurer } from './niveau'
import { creerPartie, TENUE } from './partie'
import { commeElement, fauxContexte, fauxMusee, outils } from './test/page'

const VUE = { l: 1000, h: 800 }
const DPR = 2

// Une partie sur la fausse page du musée, des effets neufs et un faux contexte de dessin.
function scene(calme = false) {
  const { header, etape } = fauxMusee()
  const releve = mesurer([header, etape].map(commeElement), VUE, outils())
  const niveau = construire(releve.mesures, VUE, 'archive')
  const partie = creerPartie(niveau.briques, niveau.date, niveau.largeur, VUE.h, { ox: niveau.ox, calme })
  const toile = fauxContexte()
  const fx = creerEffets(calme)
  const peindre = () => {
    toile.appels.length = 0
    dessiner(toile.ctx, partie, fx, releve.styles, DPR)
  }
  const brique = (texte: string) => partie.briques.find((b) => b.texte === texte)!
  // Le repère a-t-il été posé à cet endroit de l'écran (en pixels de la page) ?
  const poseEn = (x: number, y: number) =>
    toile.appels.some((a) => a[0] === 'setTransform' && Math.abs((a[5] as number) - x * DPR) < 0.01 && Math.abs((a[6] as number) - y * DPR) < 0.01)
  return { partie, fx, peindre, brique, poseEn, ...toile }
}

describe('le dessin des briques', () => {
  it('redessine la page à l’identique tant que le jeu n’a pas commencé', () => {
    const s = scene()
    s.peindre()
    expect(s.textes()).toEqual(expect.arrayContaining(['ARCHIVE,', 'RÉEL', '2014', 'comète', 'Pause', 'Ancrer ce souvenir']))
    // Le point de la frise est un disque, les deux boutons des pilules.
    expect(s.fois('arc')).toBe(1)
    expect(s.fois('roundRect')).toBe(2)
    const date = s.brique('2014')
    expect(s.poseEn(date.px + date.pl / 2, date.py + date.ph / 2)).toBe(true)
    // Ni raquette ni balle : le terrain n'apparaît qu'avec le recul de la page.
    expect(s.fois('fillRect')).toBe(0)
    expect(s.appels).toContainEqual(['clearRect', 0, 0, VUE.l, VUE.h])
  })

  it('les place dans le terrain une fois la page reculée, avec la raquette, la balle et les murs', () => {
    const s = scene()
    s.fx.cadre = 1
    s.peindre()
    const date = s.brique('2014')
    expect(s.poseEn(date.x + date.l / 2 + s.partie.ox, date.y + date.h / 2)).toBe(true)
    expect(s.poseEn(s.partie.raquette.x + s.partie.ox, s.partie.raquette.y + s.partie.raquette.h / 2)).toBe(true)
    // Deux boutons et la raquette ; le point de la frise, les deux disques de la balle, et un point par coup
    // que la date peut encaisser ; les deux murs.
    expect(s.fois('roundRect')).toBe(3)
    expect(s.fois('arc')).toBe(3 + date.pvMax)
    expect(s.fois('fillRect')).toBe(2)
  })

  it('montre les blessures de la date et la fêlure d’un bouton', () => {
    const s = scene()
    s.fx.cadre = 1
    s.peindre()
    const traits = s.fois('lineTo')
    const date = s.brique('2014')
    date.pv -= 2
    s.brique('Pause').pv = 1
    s.peindre()
    // Deux fêlures de trois segments sur la date, une sur le bouton ; un point par coup qu'elle peut encaisser.
    expect(s.fois('lineTo')).toBe(traits + 9)
    expect(s.fois('arc')).toBe(3 + date.pvMax)
  })

  it('annonce le retour d’un mot cassé par son fantôme, peu avant qu’il revienne', () => {
    const s = scene()
    s.fx.cadre = 1
    const mot = s.brique('comète')
    mot.vivante = false
    mot.retour = ANNONCE * 3
    s.peindre()
    expect(s.textes()).not.toContain('comète')
    mot.retour = ANNONCE / 2
    s.peindre()
    expect(s.textes()).toContain('comète')
    mot.retour = 0
    s.peindre()
    expect(s.textes()).not.toContain('comète')
  })

  it('dessine le filet de l’ancre, les capsules, le ralenti, la jauge de la série et la balle emballée', () => {
    const s = scene()
    s.fx.cadre = 1
    s.partie.filet = true
    s.partie.ralenti = 2
    s.partie.capsules.push({ x: 100, y: 300, genre: 'eclats' }, { x: 200, y: 320, genre: 'ancre' })
    s.partie.serie = 20
    s.partie.tenue = TENUE / 2
    s.partie.balles[0].vy = -400
    s.partie.balles[0].choc = 0
    s.peindre()
    expect(s.textes()).toEqual(expect.arrayContaining([NOMS.eclats, NOMS.ancre]))
    expect(s.fois('setLineDash')).toBe(2)
    // Deux boutons, deux capsules, la raquette et sa jauge.
    expect(s.fois('roundRect')).toBe(6)
  })

  it('dessine les éclats, les textes flottants, le tremblement et l’éclair', () => {
    const s = scene()
    s.fx.cadre = 1
    eclats(s.fx, s.brique('comète'))
    eclats(s.fx, s.brique('Pause'))
    flotter(s.fx, 300, 300, '× 2')
    secouer(s.fx, 8, 0.5)
    s.fx.eclair = 1
    s.peindre()
    expect(s.textes()).toEqual(expect.arrayContaining(['c', 'è', '× 2']))
    expect(s.appels).toContainEqual(['fillRect', 0, 0, VUE.l, VUE.h])
    // L'écran tremble : la date n'est plus posée exactement à sa place.
    const date = s.brique('2014')
    expect(s.poseEn(date.x + date.l / 2 + s.partie.ox, date.y + date.h / 2)).toBe(false)
  })
})

describe('la reconstruction de la page', () => {
  it('ne commence qu’avec elle, et finit avec toutes les briques à leur place', () => {
    const fx = creerEffets(false)
    expect(arrivee(fx, 0, 10)).toBe(0)
    fx.retour = 0
    expect(arrivee(fx, 0, 10)).toBe(0)
    fx.retour = 0.4
    // Dans l'ordre de la lecture : la première brique est plus avancée que la dernière.
    expect(arrivee(fx, 0, 10)).toBeGreaterThan(arrivee(fx, 9, 10))
    fx.retour = 1
    expect([0, 5, 9].map((rang) => arrivee(fx, rang, 10))).toEqual([1, 1, 1])
    expect(arrivee(fx, 0, 0)).toBe(1)
  })

  it('fait revenir les briques cassées en tournant, puis les repose exactement dans la page', () => {
    const s = scene()
    s.fx.cadre = 1
    for (const b of s.partie.briques) b.vivante = false
    s.fx.retour = 0.3
    s.peindre()
    expect(s.fois('rotate')).toBeGreaterThan(0)
    // Plus de raquette pendant que la page revient.
    expect(s.poseEn(s.partie.raquette.x + s.partie.ox, s.partie.raquette.y + s.partie.raquette.h / 2)).toBe(false)
    s.fx.retour = 1
    s.fx.cadre = 0
    s.peindre()
    expect(s.fois('rotate')).toBe(0)
    expect(s.textes()).toHaveLength(s.partie.briques.length - 1)
    const mot = s.brique('comète')
    expect(s.poseEn(mot.px + mot.pl / 2, mot.py + mot.ph / 2)).toBe(true)
  })

  it('en mode calme, les briques réapparaissent sur place, sans voler', () => {
    const s = scene(true)
    for (const b of s.partie.briques) b.vivante = false
    s.fx.retour = 0.3
    s.peindre()
    expect(s.fois('rotate')).toBe(0)
  })
})

describe('les éclats d’une brique', () => {
  it('sont 6 à 12 morceaux, les lettres du mot d’abord, qui vivent de 0,3 à 0,5 s', () => {
    const s = scene()
    eclats(s.fx, s.brique('comète'))
    expect(s.fx.particules).toHaveLength(6)
    expect(s.fx.particules.map((p) => p.texte).join('')).toBe('comète')
    eclats(s.fx, s.brique('Ancrer ce souvenir'))
    expect(s.fx.particules).toHaveLength(18)
    eclats(s.fx, s.brique('se'))
    // Un mot de deux lettres : deux lettres et quatre simples éclats.
    expect(s.fx.particules.slice(18).map((p) => p.texte)).toEqual(['s', 'e', '', '', '', ''])
    for (const p of s.fx.particules) {
      expect(p.duree).toBeGreaterThanOrEqual(0.3)
      expect(p.duree).toBeLessThanOrEqual(0.5)
    }
  })

  it('sont plus nombreux et durent plus longtemps quand la date cède', () => {
    const s = scene()
    eclats(s.fx, s.brique('2014'), true)
    expect(s.fx.particules).toHaveLength(28)
    expect(Math.max(...s.fx.particules.map((p) => p.duree))).toBeGreaterThan(0.7)
  })

  it('ne dépassent jamais le plafond', () => {
    const s = scene()
    for (let i = 0; i < 80; i++) eclats(s.fx, s.brique('Ancrer ce souvenir'))
    expect(s.fx.particules).toHaveLength(PARTICULES_MAX)
  })

  it('en mode calme, le mot s’efface sur place, sans texte flottant ni tremblement', () => {
    const s = scene(true)
    eclats(s.fx, s.brique('comète'))
    flotter(s.fx, 0, 0, '× 2')
    secouer(s.fx, 8, 0.5)
    expect(s.fx.particules).toMatchObject([{ texte: 'comète', vx: 0, vy: 0, vr: 0 }])
    expect(s.fx.flottants).toHaveLength(0)
    expect(amplitude(s.fx)).toBe(0)
    const { y } = s.fx.particules[0]
    animer(s.fx, 0.1)
    expect(s.fx.particules[0].y).toBe(y)
    s.peindre()
    expect(s.textes()).toContain('comète')
  })
})

describe('le tremblement et le temps qui passe', () => {
  it('part fort, retombe vite, et un choc plus faible ne remplace pas un plus fort', () => {
    const fx = creerEffets(false)
    expect(amplitude(fx)).toBe(0)
    secouer(fx, 6, 0.3)
    expect(amplitude(fx)).toBe(6)
    animer(fx, 0.15)
    expect(amplitude(fx)).toBeCloseTo(1.5)
    secouer(fx, 1, 1)
    expect(fx.force).toBe(6)
    secouer(fx, 4, 0.2)
    expect(amplitude(fx)).toBe(4)
    animer(fx, 0.3)
    expect(amplitude(fx)).toBe(0)
  })

  it('fait tomber les éclats, monter les textes flottants, et les retire à la fin de leur vie', () => {
    const s = scene()
    eclats(s.fx, s.brique('comète'))
    flotter(s.fx, 100, 100, '× 3')
    s.fx.eclair = 1
    const chute = s.fx.particules.map((p) => p.vy)
    animer(s.fx, 0.1)
    expect(s.fx.particules.every((p, i) => p.vy > chute[i])).toBe(true)
    expect(s.fx.flottants[0].y).toBeLessThan(100)
    expect(s.fx.eclair).toBe(0.5)
    expect(s.fx.temps).toBeCloseTo(0.1)
    animer(s.fx, Math.max(0.5, DUREE_FLOTTANT))
    expect(s.fx.particules).toHaveLength(0)
    expect(s.fx.flottants).toHaveLength(0)
    expect(s.fx.eclair).toBe(0)
  })
})
