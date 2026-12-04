import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxNavigateur } from '../../test/navigateur'
import { fauxPinceau, touche } from './test/niveaux'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('../casse-site/sons')
})

type Rappel = (e: unknown) => void

// Un faux navigateur pour la session : une fenêtre qui note ses écouteurs, une boîte, une toile, un document.
function monde({ hash = '', main = true, reduit = false } = {}) {
  fauxNavigateur({ reducedMotion: reduit })
  const ecoute = new Map<string, Set<Rappel>>()
  const fenetre = {
    location: { search: '', hash, pathname: '/' },
    history: { replaceState: vi.fn() },
    matchMedia: (q: string) => ({ matches: reduit && q.includes('reduced-motion') }),
    devicePixelRatio: 2,
    addEventListener: (type: string, f: Rappel) => {
      if (!ecoute.has(type)) ecoute.set(type, new Set())
      ecoute.get(type)!.add(f)
    },
    removeEventListener: (type: string, f: Rappel) => ecoute.get(type)?.delete(f),
    requestAnimationFrame: vi.fn((_f: (t: number) => void) => 7),
    cancelAnimationFrame: vi.fn(),
    setTimeout: vi.fn(() => 3),
    clearTimeout: vi.fn(),
  }
  vi.stubGlobal('window', fenetre)
  const emettre = (type: string, e: unknown) => ecoute.get(type)?.forEach((f) => f(e))
  const sons = { sonBonus: vi.fn(), sonCasse: vi.fn(), sonFin: vi.fn(), sonLance: vi.fn(), sonMur: vi.fn(), sonPerdue: vi.fn(), sonPose: vi.fn(), sonRaquette: vi.fn() }
  vi.doMock('../casse-site/sons', () => sons)
  const pinceau = fauxPinceau()
  const surToile = new Map<string, Rappel>()
  const toile = {
    width: 0,
    height: 0,
    clientWidth: 800,
    clientHeight: 600,
    getContext: () => pinceau.ctx,
    getBoundingClientRect: () => ({ left: 20, top: 0 }),
    addEventListener: (type: string, f: Rappel) => surToile.set(type, f),
    removeEventListener: (type: string) => surToile.delete(type),
  }
  const dialog = {
    open: false,
    showModal: vi.fn(() => {
      dialog.open = true
    }),
    close: vi.fn(() => {
      dialog.open = false
    }),
  }
  const doc = { activeElement: { focus: vi.fn() }, querySelector: (s: string) => (main && s === 'main' ? {} : null) }
  return { fenetre, ecoute, emettre, sons, pinceau, toile, surToile, dialog, doc }
}

async function charger(options: Parameters<typeof monde>[0] = {}) {
  const w = monde(options)
  const m = await import('./session')
  const { useQuality } = await import('../../lib/quality')
  const { useVisit } = await import('../musee/state')
  return { ...w, m, useQuality, useVisit }
}

type Seance = Awaited<ReturnType<typeof charger>>

// Ouvre le jeu et monte la boîte, comme le fait le composant.
async function monte(options: Parameters<typeof monde>[0] = {}) {
  const s = await charger(options)
  s.m.ouvrir()
  const demonter = s.m.monter(s.dialog as never, s.toile as never, s.fenetre as never, s.doc as never)
  return { ...s, demonter, p: () => s.m.session.partie! }
}

// Lance le rail et la sphère.
function jouer(s: Seance) {
  s.m.commencer()
  s.m.surTouche(touche(' '))
  s.m.pas(0.016)
}

// Place la sphère juste sous la brique k, lancée droit dessus.
function viser(s: Seance, k: number) {
  const p = s.m.session.partie!
  const br = p.niveau.briques[k]
  const b = p.balles[0]
  Object.assign(b, { x: br.x + br.l / 2, y: br.y + br.h + b.r + 1, vx: 0, vy: -p.vitesse })
  return br
}

describe('l’entrée dans le jeu', () => {
  it('le lien du plan ouvre le jeu une fois le visiteur dans le musée, et referme le plan', async () => {
    const attente = await charger({ hash: '#anomalie-2046', main: false })
    attente.m.ecouterEntrees(attente.fenetre as never, attente.doc as never)
    expect(attente.m.useAnomalie.getState().ouvert).toBe(false)
    expect(attente.fenetre.setTimeout).toHaveBeenCalled()

    const s = await charger()
    s.useVisit.getState().setPlan(true)
    const arreter = s.m.ecouterEntrees(s.fenetre as never, s.doc as never)
    expect(s.m.useAnomalie.getState().ouvert).toBe(false)
    s.fenetre.location.hash = '#anomalie-2046'
    s.emettre('hashchange', {})
    expect(s.m.useAnomalie.getState()).toMatchObject({ ouvert: true, ecran: 'accueil' })
    expect(s.useVisit.getState().plan).toBe(false)
    arreter()
    expect(s.ecoute.get('hashchange')?.size).toBe(0)
    expect(s.fenetre.clearTimeout).toHaveBeenCalled()
  })

  it('met le musée en pause, ouvre la boîte, dimensionne la toile et pose la première étape ; tout revient à la sortie', async () => {
    const s = await monte()
    expect(s.dialog.showModal).toHaveBeenCalled()
    expect(s.useQuality.getState().paused).toBe(true)
    expect([s.toile.width, s.toile.height]).toEqual([1600, 1200])
    expect(s.p().niveau.cartels.length).toBeGreaterThan(1)
    expect(s.m.useAnomalie.getState().ecran).toBe('accueil')
    s.demonter()
    expect(s.dialog.close).toHaveBeenCalled()
    expect(s.useQuality.getState().paused).toBe(false)
    expect(s.doc.activeElement.focus).toHaveBeenCalled()
    expect(s.fenetre.cancelAnimationFrame).toHaveBeenCalledWith(7)
    expect(s.m.session.partie).toBeNull()
    expect(s.ecoute.get('keydown')?.size).toBe(0)
    expect(s.surToile.size).toBe(0)
  })

  it('la boucle d’images dessine l’étape derrière l’accueil, et ne fait avancer la partie qu’une fois le rail lancé', async () => {
    const s = await monte()
    const boucle = s.fenetre.requestAnimationFrame.mock.calls[0][0]
    s.pinceau.vider()
    boucle(1000)
    boucle(1016)
    expect(s.pinceau.appels.length).toBeGreaterThan(0)
    s.m.surTouche(touche(' '))
    s.m.pas(0.016)
    expect(s.p().phase).toBe('service')
    jouer(s)
    expect(s.p().phase).toBe('jeu')
    expect(s.sons.sonLance).toHaveBeenCalled()
    expect(s.m.useAnomalie.getState().ecran).toBe('jeu')
  })
})

describe('les commandes', () => {
  it('Espace lance toujours la sphère, même quand un bouton a le focus (la correction d’Omar)', async () => {
    const s = await monte()
    s.m.commencer()
    const appui = touche(' ')
    s.emettre('keydown', appui)
    expect(appui.preventDefault).toHaveBeenCalled()
    expect(s.m.session.commande.lancer).toBe(true)
    // Le clic d'un bouton activé à l'Espace part au relâchement : il est retenu aussi.
    const relache = touche(' ')
    s.emettre('keyup', relache)
    expect(relache.preventDefault).toHaveBeenCalled()
    s.m.pas(0.016)
    expect(s.p().phase).toBe('jeu')
    expect(s.m.session.commande.lancer).toBe(false)
  })

  it('P met en pause et reprend, R demande le rappel, une autre touche ne fait rien', async () => {
    const s = await monte()
    jouer(s)
    s.m.surTouche(touche('p'))
    expect(s.m.useAnomalie.getState().pause).toBe(true)
    expect(s.p().pause).toBe(true)
    s.m.surTouche(touche('P', { repeat: true }))
    expect(s.p().pause).toBe(true)
    s.m.surTouche(touche('P'))
    expect(s.m.useAnomalie.getState().pause).toBe(false)
    s.m.surTouche(touche('r'))
    expect(s.m.session.commande.rappel).toBe(true)
    const autre = touche('x')
    s.m.surTouche(autre)
    expect(autre.preventDefault).not.toHaveBeenCalled()
  })

  it('les flèches, la souris et le doigt déplacent le dispositif', async () => {
    const s = await monte()
    jouer(s)
    s.m.surTouche(touche('ArrowRight'))
    expect(s.m.session.commande.axe).toBe(1)
    s.m.surTouche(touche('ArrowLeft'))
    expect(s.m.session.commande.axe).toBe(0)
    s.m.surRelache(touche('ArrowRight'))
    expect(s.m.session.commande.axe).toBe(-1)
    s.m.surRelache(touche('ArrowLeft'))
    expect(s.m.session.commande.axe).toBe(0)
    s.m.surRelache(touche('a'))
    s.surToile.get('pointermove')!({ clientX: 220 })
    expect(s.m.session.commande.cible).toBe(200)
    s.surToile.get('pointerdown')!({ clientX: 120 })
    expect(s.m.session.commande).toMatchObject({ cible: 100, lancer: true })
  })

  it('les touches du jeu attendent le lancement du rail ; Échap quitte et efface l’ancre de l’adresse', async () => {
    const s = await monte({ hash: '#anomalie-2046' })
    const p = touche('p')
    s.m.surTouche(p)
    expect(p.preventDefault).not.toHaveBeenCalled()
    s.m.basculerPause()
    expect(s.m.useAnomalie.getState().pause).toBe(false)
    s.m.surTouche(touche('Escape'))
    expect(s.m.useAnomalie.getState().ouvert).toBe(false)
    expect(s.fenetre.history.replaceState).toHaveBeenCalled()
    // Fermé, le jeu n'écoute plus rien, et quitter une seconde fois ne fait rien.
    const apres = touche('Escape')
    s.m.surTouche(apres)
    expect(apres.preventDefault).not.toHaveBeenCalled()
    s.m.quitter()
    expect(s.fenetre.history.replaceState).toHaveBeenCalledTimes(1)
  })
})

describe('ce que la partie fait entendre et dire', () => {
  it('casse, souvenir libéré, capsule, murs, dispositif : un son, et une annonce pour les lecteurs d’écran', async () => {
    const s = await monte()
    jouer(s)
    const p = s.p()
    // Toutes les briques du premier cartel sauf une tiennent déjà à peine : la prochaine le libère.
    const siennes = p.niveau.briques.filter((br) => br.cartel === 0)
    const reste = siennes.length - 1
    for (const br of siennes.slice(0, Math.max(0, reste - 1))) br.vivante = false
    p.niveau.cartels[0].restantes = siennes.length - Math.max(0, reste - 1)
    const k = p.niveau.briques.indexOf(siennes[siennes.length - 1])
    viser(s, k)
    s.m.pas(0.01)
    expect(s.sons.sonCasse).toHaveBeenCalled()
    expect(s.sons.sonPose).toHaveBeenCalled()
    expect(s.m.useAnomalie.getState().annonce).toMatch(/^Souvenir libéré : \d{4} · (Réel|Fiction), /)
    expect(s.m.useAnomalie.getState().liberes).toHaveLength(1)

    p.capsules.push({ x: p.raquette.x, y: p.raquette.y - 2, pouvoir: 'multi' })
    s.m.pas(0.001)
    expect(s.sons.sonBonus).toHaveBeenCalled()
    expect(s.m.useAnomalie.getState().annonce).toBe('Multiballe !')

    Object.assign(p.balles[0], { x: 8, y: 400, vx: -p.vitesse, vy: 0 })
    s.m.pas(0.01)
    expect(s.sons.sonMur).toHaveBeenCalled()
    const r = p.raquette
    p.balles.length = 1
    Object.assign(p.balles[0], { x: r.x, y: r.y - p.balles[0].r - 1, vx: 0, vy: p.vitesse })
    s.m.pas(0.01)
    expect(s.sons.sonRaquette).toHaveBeenCalled()
  })

  it('une étape finie annonce la suivante ; la dernière sphère perdue ouvre le bilan', async () => {
    const s = await monte()
    jouer(s)
    const p = s.p()
    p.temps = 0.005
    Object.assign(p.balles[0], { x: 50, y: 400, vx: p.vitesse, vy: 0 })
    s.m.pas(0.01)
    expect(s.m.useAnomalie.getState().annonce).toBe('Le rail avance : 2011–2015, Cap sur Mars.')
    s.m.pas(2)
    expect(s.p().etape).toBe(1)
    s.m.surTouche(touche(' '))
    s.m.pas(0.016)
    p.vies = 1
    Object.assign(p.balles[0], { x: 300, y: p.h + 60, vx: 0, vy: p.vitesse })
    s.m.pas(0.01)
    expect(s.sons.sonPerdue).toHaveBeenCalled()
    expect(s.sons.sonFin).toHaveBeenCalledWith(false)
    expect(s.m.useAnomalie.getState()).toMatchObject({ ecran: 'fin', phase: 'perdu', vies: 0 })
    expect(s.m.useAnomalie.getState().manques.length).toBeGreaterThan(0)
  })

  it('au terminus, le rail annonce 2046 et le bilan s’ouvre sur une victoire', async () => {
    const s = await monte()
    jouer(s)
    const p = s.p()
    p.etape = p.total - 1
    p.temps = 0.005
    Object.assign(p.balles[0], { x: 50, y: 400, vx: p.vitesse, vy: 0 })
    s.m.pas(0.01)
    expect(s.m.useAnomalie.getState().annonce).toBe('Le rail arrive en 2046.')
    s.m.pas(2)
    expect(s.sons.sonFin).toHaveBeenCalledWith(true)
    expect(s.m.useAnomalie.getState()).toMatchObject({ ecran: 'fin', phase: 'gagne' })
  })
})

describe('la taille de la toile', () => {
  it('redimensionnée en pleine partie, l’étape est reposée sans perdre les souvenirs libérés', async () => {
    const s = await monte()
    jouer(s)
    const p = s.p()
    p.niveau.cartels[0].libere = true
    s.toile.clientWidth = 390
    s.toile.clientHeight = 700
    s.emettre('resize', {})
    expect(p).toMatchObject({ l: 390, h: 700 })
    expect(p.raquette.y).toBe(700 - 34)
    expect(p.niveau.cartels[0].libere).toBe(true)
    expect(p.niveau.briques.filter((br) => br.cartel === 0).every((br) => !br.vivante)).toBe(true)
    expect(p.niveau.briques.filter((br) => br.cartel === 1).every((br) => br.vivante)).toBe(true)
    // La même taille ne repose rien.
    const niveau = p.niveau
    s.emettre('resize', {})
    expect(p.niveau).toBe(niveau)
  })

  it('sans toile, une partie se prépare quand même (mesure estimée du texte)', async () => {
    const s = await charger()
    s.m.dimensionner({ devicePixelRatio: 1 })
    s.m.commencer()
    expect(s.m.session.partie?.niveau.briques.length).toBeGreaterThan(0)
  })
})
