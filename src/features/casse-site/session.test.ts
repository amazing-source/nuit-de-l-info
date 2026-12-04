import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Partie } from './partie'
import { fausseSeance } from './test/page'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type Options = Parameters<typeof fausseSeance>[0]

// Ouvre le jeu sur la fausse page du musée. Les modules sont chargés après le faux navigateur.
async function ouvrir(options: Options = {}) {
  const s = fausseSeance(options)
  const m = await import('./session')
  const { useQuality } = await import('../../lib/quality')
  const { useVisit } = await import('../musee/state')
  const demonter = m.monter(s.dialog, s.toile)
  return { s, m, useQuality, useVisit, demonter, partie: () => m.session.partie!, fx: () => m.session.fx!, etat: () => m.useCasse.getState() }
}

type Seance = Awaited<ReturnType<typeof ouvrir>>

const touche = (key: string, type = 'keydown', extra: { repeat?: boolean; target?: unknown } = {}) => ({ key, type, repeat: false, preventDefault: vi.fn(), target: null, ...extra })

// Passe l'intro et lance la balle.
function engager({ m }: Seance) {
  m.pas(m.INTRO)
  m.surTouche(touche(' '))
  m.pas(0.001)
}

// Place la balle juste sous une brique, lancée droit dessus.
function viser(p: Partie, texte: string) {
  const br = p.briques.find((b) => b.texte === texte)!
  const b = p.balles[0]
  Object.assign(b, { x: br.x + br.l / 2, y: br.y + br.h + b.r + 1, vx: 0, vy: -p.vitesse })
  return br
}

// Laisse passer le temps par petits pas, comme le ferait la boucle d'images.
function attendre({ m }: Seance, secondes: number) {
  for (let t = 0; t < secondes; t += 0.02) m.pas(0.02)
}

// Avance jusqu'à ce qu'une condition soit vraie (dix secondes de jeu au plus).
function jusqua(j: Seance, condition: () => boolean) {
  for (let i = 0; i < 500 && !condition(); i++) j.m.pas(0.02)
}

describe('l’entrée dans le jeu', () => {
  it('attend que la page du musée soit posée devant une station', async () => {
    const s = fausseSeance()
    const m = await import('./session')
    vi.useFakeTimers()
    let temps = 0
    const tic = (ms: number) => {
      temps += ms
      vi.advanceTimersByTime(300)
    }
    const arreter = m.surveiller(document, () => temps)
    tic(0)
    expect(m.useCasse.getState().pret).toBe(false)
    tic(m.REPOS)
    expect(m.useCasse.getState().pret).toBe(true)
    // L'embarcation repart : plus question de jouer, jusqu'à ce qu'elle soit de nouveau arrêtée depuis un moment.
    s.musee.etape.className = 'etape en-route'
    tic(10)
    expect(m.useCasse.getState().pret).toBe(false)
    s.musee.etape.className = 'etape'
    tic(m.REPOS / 2)
    expect(m.useCasse.getState().pret).toBe(false)
    tic(m.REPOS)
    expect(m.useCasse.getState().pret).toBe(true)
    arreter()
  })

  it('n’est jamais prête sans station à l’écran', async () => {
    fausseSeance()
    const m = await import('./session')
    vi.useFakeTimers()
    let temps = 0
    const arreter = m.surveiller({ querySelector: () => null } as unknown as Document, () => (temps += 5000))
    vi.advanceTimersByTime(900)
    expect(m.useCasse.getState().pret).toBe(false)
    arreter()
  })

  it('s’ouvre à la demande, tout de suite si la page est posée, sinon dès qu’elle l’est', async () => {
    fausseSeance()
    const m = await import('./session')
    const { useVisit } = await import('../musee/state')
    vi.useFakeTimers()
    let temps = 0
    const arreter = m.surveiller(document, () => temps)
    useVisit.setState({ plan: true })
    m.demander()
    // Le plan du musée se referme ; la page n'est pas encore posée : on attend.
    expect(useVisit.getState().plan).toBe(false)
    expect(m.useCasse.getState().ouvert).toBe(false)
    temps = m.REPOS
    vi.advanceTimersByTime(300)
    expect(m.useCasse.getState().ouvert).toBe(true)
    m.useCasse.setState({ ouvert: false })
    m.demander()
    expect(m.useCasse.getState().ouvert).toBe(true)
    arreter()
    m.useCasse.setState({ ouvert: false })
    m.demander()
    expect(m.useCasse.getState().ouvert).toBe(false)
  })

  it('écoute le lien du plan (#casse-site) et la touche B, sauf dans un champ ou une boîte de dialogue', async () => {
    fausseSeance()
    const m = await import('./session')
    const { useVisit } = await import('../musee/state')
    const ecoutes = new Map<string, (event: unknown) => void>()
    const fenetre = {
      location: { hash: '' },
      addEventListener: (type: string, action: (event: unknown) => void) => void ecoutes.set(type, action),
      removeEventListener: (type: string) => void ecoutes.delete(type),
    } as unknown as Window
    const arreter = m.ecouterEntrees(fenetre)
    // `demander` referme le plan : c'est à cela qu'on voit qu'elle a été appelée.
    const demandee = (action: () => void) => {
      useVisit.setState({ plan: true })
      action()
      return !useVisit.getState().plan
    }
    const b = (extra = {}) => ecoutes.get('keydown')?.({ key: 'B', target: { closest: () => null }, ...extra })
    expect(demandee(() => b())).toBe(false)
    m.useCasse.setState({ pret: true })
    expect(demandee(() => b())).toBe(true)
    expect(demandee(() => b({ key: 'a' }))).toBe(false)
    expect(demandee(() => b({ ctrlKey: true }))).toBe(false)
    expect(demandee(() => b({ target: { closest: () => ({}) } }))).toBe(false)
    expect(demandee(() => ecoutes.get('hashchange')?.({}))).toBe(false)
    fenetre.location.hash = m.ANCRE
    expect(demandee(() => ecoutes.get('hashchange')?.({}))).toBe(true)
    arreter()
    expect(ecoutes.size).toBe(0)
    // Une adresse qui porte déjà l'ancre ouvre le jeu dès l'arrivée.
    expect(demandee(() => m.ecouterEntrees(fenetre)())).toBe(true)
  })
})

describe('l’ouverture du jeu', () => {
  it('relève la page, la cache derrière la toile, met la scène 3D en pause et prend le clavier', async () => {
    const j = await ouvrir()
    expect(j.partie().briques.map((b) => b.texte)).toEqual(expect.arrayContaining(['2014', 'ARCHIVE,', 'Pause', 'Ancrer ce souvenir']))
    expect(j.partie().briques[j.partie().date].texte).toBe('2014')
    expect(j.s.toile).toMatchObject({ width: 1000, height: 800 })
    expect(j.s.dialog.open).toBe(true)
    expect(j.s.toile.focus).toHaveBeenCalled()
    expect(j.s.classes.has(j.m.CLASSE)).toBe(true)
    expect(j.useQuality.getState().paused).toBe(true)
    expect(j.etat()).toMatchObject({ etape: 'intro', vies: 3, score: 0, nettete: 1, service: true })
    expect(j.etat().conseil).toContain('Archive')
    expect([...j.s.ecoutes.keys()].sort()).toEqual(['keydown', 'keyup', 'pointerdown', 'pointermove', 'resize', 'visibilitychange'])
    expect(j.s.images).toHaveLength(1)
  })

  it('rend tout au musée quand on la démonte', async () => {
    const j = await ouvrir({ hash: '#casse-site' })
    j.demonter()
    expect(j.s.ecoutes.size).toBe(0)
    expect(j.s.images).toHaveLength(0)
    expect(j.s.dialog.open).toBe(false)
    expect(j.s.classes.has(j.m.CLASSE)).toBe(false)
    expect(j.useQuality.getState().paused).toBe(false)
    expect(j.s.location.hash).toBe('')
  })

  it('ne touche pas à la pause du musée si elle était déjà mise, et joue en mode calme si on le demande', async () => {
    const j = await ouvrir({ reducedMotion: true })
    expect(j.partie().calme).toBe(true)
    expect(j.fx().calme).toBe(true)
    j.demonter()
    expect(j.useQuality.getState().paused).toBe(true)
  })

  it('renonce s’il n’y a rien à casser, ou pas de toile', async () => {
    const vide = await ouvrir({ vide: true })
    expect(vide.s.dialog.open).toBe(false)
    expect(vide.etat().ouvert).toBe(false)
    expect(vide.s.classes.size).toBe(0)
    vide.m.useCasse.setState({ ouvert: true })
    vide.m.monter(null, null)()
    expect(vide.etat().ouvert).toBe(false)
  })

  it('dessine une image à chaque tour de boucle, et s’arrête à l’écran de fin', async () => {
    const j = await ouvrir()
    j.s.image(performance.now() + 16)
    expect(j.s.fois('clearRect')).toBe(1)
    expect(j.s.textes()).toContain('2014')
    expect(j.s.images).toHaveLength(1)
    j.m.session.etape = 'fin'
    j.s.image(performance.now() + 32)
    expect(j.s.images).toHaveLength(0)
    // Rejouer relance la boucle, une seule fois.
    j.m.rejouer()
    j.m.session.relancer()
    expect(j.s.images).toHaveLength(1)
    expect(j.etat().etape).toBe('intro')
  })
})

describe('les commandes', () => {
  it('la page recule pendant l’intro, puis Espace lance la balle', async () => {
    const j = await ouvrir()
    j.m.pas(j.m.INTRO / 2)
    expect(j.fx().cadre).toBeCloseTo(0.5)
    expect(j.etat().etape).toBe('intro')
    j.m.pas(j.m.INTRO / 2)
    expect(j.fx().cadre).toBe(1)
    expect(j.etat().etape).toBe('jeu')
    const espace = touche(' ')
    j.m.surTouche(espace)
    expect(espace.preventDefault).toHaveBeenCalled()
    j.m.pas(0.001)
    expect(j.partie().phase).toBe('jeu')
    expect(j.etat().service).toBe(false)
    expect(j.m.session.commande.lancer).toBe(false)
  })

  it('les flèches et Q/D déplacent la raquette, la souris la place, moins le décalage du terrain', async () => {
    const j = await ouvrir()
    const { commande } = j.m.session
    j.m.surPointeur({ clientX: 500, type: 'pointermove' })
    expect(commande).toMatchObject({ cible: 500 - j.partie().ox, lancer: false })
    j.m.surPointeur({ clientX: 300, type: 'pointerdown' })
    expect(commande).toMatchObject({ cible: 300 - j.partie().ox, lancer: true })
    j.m.surTouche(touche('ArrowLeft'))
    expect(commande).toMatchObject({ axe: -1, cible: null })
    j.m.surTouche(touche('D'))
    expect(commande.axe).toBe(0)
    j.m.surTouche(touche('ArrowLeft', 'keyup'))
    expect(commande.axe).toBe(1)
    j.m.surTouche(touche('d', 'keyup'))
    expect(commande.axe).toBe(0)
  })

  it('ignore les autres touches, les répétitions, et laisse Espace aux boutons', async () => {
    const j = await ouvrir()
    j.m.session.commande.lancer = false
    const autre = touche('x')
    j.m.surTouche(autre)
    j.m.surTouche(touche(' ', 'keydown', { repeat: true }))
    j.m.surTouche(touche('Enter', 'keydown', { target: { tagName: 'BUTTON' } }))
    j.m.surTouche(touche(' ', 'keyup'))
    expect(autre.preventDefault).not.toHaveBeenCalled()
    expect(j.m.session.commande.lancer).toBe(false)
  })

  it('P met en pause et reprend ; rien n’avance pendant la pause', async () => {
    const j = await ouvrir()
    j.m.surTouche(touche('p'))
    // Pas de pause pendant l'intro.
    expect(j.etat().pause).toBe(false)
    engager(j)
    j.m.surTouche(touche('P'))
    expect(j.etat().pause).toBe(true)
    const { y } = j.partie().balles[0]
    j.m.pas(0.1)
    expect(j.partie().balles[0].y).toBe(y)
    j.m.basculerPause()
    expect(j.etat().pause).toBe(false)
    j.m.pas(0.01)
    expect(j.partie().balles[0].y).not.toBe(y)
  })

  it('se met en pause toute seule quand l’onglet passe en arrière-plan', async () => {
    const j = await ouvrir()
    engager(j)
    j.m.surAbsence()
    expect(j.etat().pause).toBe(false)
    vi.stubGlobal('document', { ...document, hidden: true })
    j.m.surAbsence()
    j.m.surAbsence()
    expect(j.etat().pause).toBe(true)
  })
})

describe('ce que la partie déclenche', () => {
  it('une brique cassée : des éclats, un tremblement, le score et la netteté de la page', async () => {
    const j = await ouvrir()
    engager(j)
    viser(j.partie(), 'comète')
    j.m.pas(0.02)
    expect(j.fx().particules.length).toBeGreaterThanOrEqual(6)
    expect(j.fx().reste).toBeGreaterThan(0)
    expect(j.etat()).toMatchObject({ score: 10, serie: 1 })
    expect(j.etat().nettete).toBeCloseTo(11 / 12)
  })

  it('un multiplicateur qui grimpe s’affiche au-dessus de la brique', async () => {
    const j = await ouvrir()
    engager(j)
    j.partie().serie = 4
    j.partie().tenue = 3
    viser(j.partie(), 'comète')
    j.m.pas(0.02)
    expect(j.fx().flottants.map((f) => f.texte)).toEqual(['×\u202f2'])
  })

  it('un bouton fêlé, puis cassé, lâche son bonus ; l’attraper l’annonce', async () => {
    const j = await ouvrir()
    engager(j)
    const bouton = viser(j.partie(), 'Ancrer ce souvenir')
    j.m.pas(0.02)
    expect(bouton).toMatchObject({ pv: 1, vivante: true })
    expect(j.fx().reste).toBeGreaterThan(0)
    attendre(j, 0.1)
    viser(j.partie(), 'Ancrer ce souvenir')
    j.m.pas(0.02)
    expect(bouton.vivante).toBe(false)
    expect(j.partie().capsules).toMatchObject([{ genre: 'ancre' }])
    attendre(j, 0.2)
    Object.assign(j.partie().capsules[0], { x: j.partie().raquette.x, y: j.partie().raquette.y })
    j.m.pas(0.02)
    expect(j.partie().filet).toBe(true)
    expect(j.etat().message).toContain('Ancre')
  })

  it('les autres événements passent sans casse : mur, raquette, filet, retour d’un mot, série qui retombe, balle perdue', async () => {
    const j = await ouvrir()
    engager(j)
    const p = j.partie()
    const balle = p.balles[0]
    Object.assign(balle, { x: balle.r + 1, y: 400, vx: -p.vitesse, vy: -p.vitesse })
    j.m.pas(0.02)
    expect(balle.vx).toBeGreaterThan(0)
    Object.assign(balle, { x: p.raquette.x, y: p.raquette.y - balle.r - 2, vx: 0, vy: p.vitesse })
    j.m.pas(0.02)
    expect(balle.vy).toBeLessThan(0)
    p.filet = true
    Object.assign(balle, { x: 20, y: p.bas - balle.r - 2, vx: 0, vy: p.vitesse })
    j.m.pas(0.02)
    expect(p.filet).toBe(false)
    const mot = p.briques.find((b) => b.texte === 'comète')!
    Object.assign(mot, { vivante: false, retour: 0.01 })
    Object.assign(p, { serie: 3, tenue: 0.01 })
    Object.assign(balle, { x: 20, y: 500, vx: 0, vy: -10 })
    j.m.pas(0.02)
    expect(mot.vivante).toBe(true)
    expect(j.etat().serie).toBe(0)
    Object.assign(balle, { x: 20, y: p.bas + 30, vx: 0, vy: p.vitesse })
    j.m.pas(0.02)
    expect(j.etat()).toMatchObject({ vies: 2, service: true })
    expect(j.fx().reste).toBeGreaterThan(0)
  })
})

describe('la fin de partie', () => {
  it('la date cède, tout s’effondre, puis le musée se souvient : la page se reconstruit avant l’écran de fin', async () => {
    const j = await ouvrir()
    engager(j)
    const date = viser(j.partie(), '2014')
    date.pv = 1
    j.m.pas(0.02)
    expect(j.partie().phase).toBe('cascade')
    expect(j.fx().eclair).toBeGreaterThan(0)
    jusqua(j, () => j.partie().phase === 'gagne')
    expect(j.partie().phase).toBe('gagne')
    expect(j.etat()).toMatchObject({ etape: 'silence', nettete: 0, message: 'Tout est oublié.' })
    expect(j.etat().resultat).toMatchObject({ gagne: true, reste: 0 })
    attendre(j, j.m.SILENCE + 0.05)
    expect(j.etat().etape).toBe('reconstruction')
    attendre(j, j.m.RETOUR / 2)
    expect(j.fx().retour).toBeGreaterThan(0.3)
    expect(j.fx().cadre).toBeLessThan(1)
    expect(j.etat().nettete).toBeGreaterThan(0.2)
    attendre(j, j.m.RETOUR)
    expect(j.etat().etape).toBe('fin')
    expect(j.fx()).toMatchObject({ retour: 1, cadre: 0 })
    expect(j.etat().nettete).toBeCloseTo(1)
    // Rejouer : une partie neuve sur la même page.
    j.m.rejouer()
    expect(j.etat()).toMatchObject({ etape: 'intro', score: 0, nettete: 1, resultat: null })
    expect(j.partie().briques.every((b) => b.vivante)).toBe(true)
  })

  it('la dernière balle tombe : la mémoire a tenu, et la page revient quand même', async () => {
    const j = await ouvrir()
    engager(j)
    const p = j.partie()
    p.vies = 1
    viser(p, 'comète')
    j.m.pas(0.02)
    attendre(j, 0.2)
    Object.assign(p.balles[0], { x: 20, y: p.bas + 30, vx: 0, vy: p.vitesse })
    j.m.pas(0.02)
    expect(j.etat().resultat).toMatchObject({ gagne: false, mention: 'La mémoire a tenu.' })
    expect(j.etat().resultat?.reste).toBeCloseTo(11 / 12)
    attendre(j, j.m.SILENCE + j.m.RETOUR + 0.2)
    expect(j.etat().etape).toBe('fin')
    expect(p.balles).toHaveLength(0)
  })

  it('quitter en cours de partie reconstruit la page (vite), puis rend la main au musée', async () => {
    const j = await ouvrir({ hash: '#casse-site' })
    vi.useFakeTimers()
    engager(j)
    j.m.basculerPause()
    const echap = { preventDefault: vi.fn() }
    j.m.annuler(echap)
    expect(echap.preventDefault).toHaveBeenCalled()
    expect(j.etat()).toMatchObject({ etape: 'reconstruction', pause: false })
    attendre(j, j.m.RETOUR_VITE + 0.05)
    expect(j.etat().etape).toBe('ferme')
    expect(j.s.classes.has(j.m.CLASSE)).toBe(false)
    expect(j.s.classes.has('casse-part')).toBe(true)
    expect(j.useQuality.getState().paused).toBe(false)
    expect(j.s.location.hash).toBe('')
    j.m.useCasse.setState({ ouvert: true })
    vi.advanceTimersByTime(j.m.FONDU)
    expect(j.etat().ouvert).toBe(false)
    // Déjà parti : un second appel ne fait rien.
    j.m.useCasse.setState({ ouvert: true })
    j.m.quitter()
    vi.advanceTimersByTime(j.m.FONDU)
    expect(j.etat().ouvert).toBe(true)
  })

  it.each([
    ['quitter à l’écran de fin', (j: Seance) => ((j.m.session.etape = 'fin'), j.m.quitter())],
    ['redimensionner la fenêtre', (j: Seance) => j.s.ecoutes.get('resize')?.({})],
  ])('%s rend la main tout de suite', async (_nom, action) => {
    const j = await ouvrir()
    vi.useFakeTimers()
    action(j)
    expect(j.etat().etape).toBe('ferme')
    expect(j.s.classes.has(j.m.CLASSE)).toBe(false)
  })

  it('si le navigateur ferme la boîte de lui-même, on rend la main sans attendre', async () => {
    const j = await ouvrir()
    j.m.useCasse.setState({ ouvert: true })
    j.m.surFermeture()
    expect(j.etat().ouvert).toBe(true)
    j.s.dialog.close()
    j.m.surFermeture()
    expect(j.etat()).toMatchObject({ ouvert: false, etape: 'ferme' })
    expect(j.s.classes.has(j.m.CLASSE)).toBe(false)
  })

  it('sans partie, les commandes ne font rien', async () => {
    fausseSeance()
    const m = await import('./session')
    m.pas(0.1)
    m.basculerPause()
    m.surAbsence()
    m.session.mesures = []
    m.rejouer()
    expect(m.session.partie).toBeNull()
    expect(m.useCasse.getState().etape).toBe('ferme')
  })
})
