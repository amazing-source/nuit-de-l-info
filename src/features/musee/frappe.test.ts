import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ATTENTE,
  ATTENTE_REQUETE,
  calendrier,
  FIN_SECOURS,
  MARGE,
  minuteriesDuNavigateur,
  piloterFrappe,
  piloterIntro,
  POSE,
  sansRisque,
  ULTIME,
  veillerFin,
  type Minuteries,
} from './frappe'
import { DEMANDES, rythme } from './intro'
import { prng } from './hasard'

// Une horloge factice : le temps n'avance que quand le test le dit, et les minuteries partent dans l'ordre exact.
// `perdre` simule un navigateur qui laisse tomber certaines minuteries (le rang de la pose, à partir de 0).
function horloge(perdre: number[] = []) {
  let maintenant = 0
  let rang = 0
  let numero = 0
  const file = new Map<number, { quand: number; action: () => void }>()
  const minuteries: Minuteries = {
    poser: (action, delai) => {
      const id = ++numero
      if (!perdre.includes(rang++)) file.set(id, { quand: maintenant + delai, action })
      return id
    },
    annuler: (id) => {
      file.delete(id as number)
    },
  }
  const avancer = (duree: number) => {
    const fin = maintenant + duree
    for (;;) {
      let prochaine: [number, { quand: number; action: () => void }] | null = null
      for (const entree of file) if (entree[1].quand <= fin && (!prochaine || entree[1].quand < prochaine[1].quand)) prochaine = entree
      if (!prochaine) break
      file.delete(prochaine[0])
      maintenant = prochaine[1].quand
      prochaine[1].action()
    }
    maintenant = fin
  }
  return { minuteries, avancer, enAttente: () => file.size, maintenant: () => maintenant }
}

function monter({ demande = DEMANDES[0], attente, perdre, taper }: { demande?: string; attente?: number; perdre?: number[]; taper?: (texte: string) => void } = {}) {
  const h = horloge(perdre)
  const tapes: string[] = []
  const touches: (string | null)[] = []
  const envois: { texte: string; quand: number }[] = []
  const erreurs: unknown[] = []
  const main = piloterFrappe({
    demande,
    attente,
    taper: (texte, touche) => {
      taper?.(texte)
      tapes.push(texte)
      touches.push(touche)
    },
    envoyer: (texte) => envois.push({ texte, quand: h.maintenant() }),
    minuteries: h.minuteries,
    signaler: (erreur) => erreurs.push(erreur),
  })
  return { ...h, main, tapes, touches, envois, erreurs, plan: calendrier(demande, attente) }
}

describe('la main qui tape la requête dans l’intro', () => {
  it('commence une seconde après l’ouverture, tape la demande lettre par lettre, puis l’envoie une fois', () => {
    const m = monter()
    m.avancer(ATTENTE)
    expect(m.tapes).toEqual([])
    m.avancer(rythme(DEMANDES[0])[0])
    expect(m.tapes).toEqual(['f'])
    m.avancer(m.plan.envoi - m.maintenant() - 1)
    expect(m.tapes.at(-1)).toBe(DEMANDES[0])
    expect(m.tapes).toHaveLength([...DEMANDES[0]].length)
    expect(m.envois).toEqual([])
    m.avancer(1)
    expect(m.envois).toEqual([{ texte: DEMANDES[0], quand: m.plan.envoi }])
    // Plus rien ne reste en attente : ni lettre, ni filet.
    expect(m.enAttente()).toBe(0)
    m.avancer(ULTIME)
    expect(m.envois).toHaveLength(1)
    expect(m.erreurs).toEqual([])
  })

  it('part vite : la première lettre arrive à peine plus d’une seconde après l’ouverture', () => {
    expect(ATTENTE).toBe(1000)
    for (const demande of DEMANDES) expect(calendrier(demande).lettres[0]).toBeLessThan(1200)
  })

  it('allume la bonne touche du clavier dessiné, ou aucune pour un caractère absent du clavier', () => {
    const m = monter({ demande: 'Il fait 4 h.' })
    m.avancer(m.plan.envoi)
    expect(m.touches).toEqual(['i', 'l', 'espace', 'f', 'a', 'i', 't', 'espace', null, 'espace', 'h', ';'])
  })

  it('tape une requête venue de l’adresse presque aussitôt', () => {
    const m = monter({ demande: 'la recette de la raclette', attente: ATTENTE_REQUETE })
    m.avancer(ATTENTE_REQUETE + rythme('la recette de la raclette')[0])
    expect(m.tapes).toEqual(['l'])
    m.avancer(m.plan.envoi)
    expect(m.envois.map((e) => e.texte)).toEqual(['la recette de la raclette'])
  })

  it('envoie quand même si une lettre fait planter l’affichage, sans attendre la fin', () => {
    let fois = 0
    const m = monter({
      taper: () => {
        fois += 1
        if (fois === 3) throw new Error('rendu impossible')
      },
    })
    m.avancer(m.plan.lettres[2])
    expect(m.erreurs).toHaveLength(1)
    expect(m.envois).toEqual([{ texte: DEMANDES[0], quand: m.plan.lettres[2] }])
    expect(m.enAttente()).toBe(0)
  })

  it('ne laisse jamais une erreur à l’envoi remonter jusqu’au navigateur', () => {
    const h = horloge()
    const erreurs: unknown[] = []
    piloterFrappe({
      demande: 'ok',
      taper: () => {},
      envoyer: () => {
        throw new Error('envoi impossible')
      },
      minuteries: h.minuteries,
      signaler: (erreur) => erreurs.push(erreur),
    })
    expect(() => h.avancer(ULTIME)).not.toThrow()
    expect(erreurs).toHaveLength(1)
  })

  it('envoie grâce au filet si la minuterie d’envoi se perd, peu après la fin prévue', () => {
    const lettres = [...DEMANDES[0]].length
    // Les poses, dans l'ordre : chaque lettre, l'envoi, puis le filet. On perd l'envoi.
    const m = monter({ perdre: [lettres] })
    m.avancer(m.plan.envoi)
    expect(m.envois).toEqual([])
    m.avancer(MARGE)
    expect(m.envois).toEqual([{ texte: DEMANDES[0], quand: m.plan.filet }])
  })

  it('envoie la demande entière grâce au filet, même si toutes les lettres et l’envoi se perdent', () => {
    const lettres = [...DEMANDES[1]].length
    const m = monter({ demande: DEMANDES[1], perdre: Array.from({ length: lettres + 1 }, (_, i) => i) })
    m.avancer(m.plan.filet)
    expect(m.tapes).toEqual([])
    expect(m.envois.map((e) => e.texte)).toEqual([DEMANDES[1]])
  })

  it('n’envoie rien et ne laisse rien en attente une fois l’intro fermée (Échap, « Passer l’intro »)', () => {
    const m = monter()
    m.avancer(ATTENTE + 300)
    const avant = m.tapes.length
    m.main.arreter()
    expect(m.enAttente()).toBe(0)
    m.avancer(ULTIME)
    expect(m.tapes).toHaveLength(avant)
    expect(m.envois).toEqual([])
    // Fermer deux fois ne casse rien.
    expect(() => m.main.arreter()).not.toThrow()
  })

  it('va toujours au bout : des centaines de requêtes, accents, emoji, ponctuation, 80 caractères, une seule lettre', () => {
    const hasard = prng(2026)
    const alphabet = 'abcdefghijklmnopqrstuvwxyzéèàçôû ,.;:!?\'’0123456789🙂🚀'
    const requetes = [...DEMANDES, 'a', '?', '🚀', 'x'.repeat(80), 'é è à ç', 'réécris tout, puis… pousse sur main !']
    for (let i = 0; i < 300; i++) {
      const longueur = 1 + Math.floor(hasard() * 80)
      requetes.push(Array.from({ length: longueur }, () => alphabet[Math.floor(hasard() * alphabet.length)]).join(''))
    }
    for (const demande of requetes) {
      for (const attente of [ATTENTE, ATTENTE_REQUETE]) {
        const m = monter({ demande, attente })
        m.avancer(m.plan.filet + 1)
        expect(m.envois).toEqual([{ texte: demande, quand: m.plan.envoi }])
        expect(m.tapes.at(-1)).toBe(demande)
        expect(m.tapes).toHaveLength([...demande].length)
        expect(m.enAttente()).toBe(0)
      }
    }
  })

  it('tient dans le temps : même la plus longue demande part en moins de quinze secondes', () => {
    for (const demande of [...DEMANDES, 'x'.repeat(80)]) expect(calendrier(demande).envoi).toBeLessThan(15_000)
    // Le filet passe toujours après l'envoi prévu, jamais avant : il ne coupe pas la main.
    for (const demande of DEMANDES) expect(calendrier(demande).filet).toBe(calendrier(demande).envoi + MARGE)
    expect(calendrier('ab').envoi).toBe(ATTENTE + rythme('ab')[0] + rythme('ab')[1] + POSE)
  })
})

describe('les filets de toute l’intro', () => {
  it('ouvrent le musée au plus tard FIN_SECOURS après l’envoi, si l’animation cale', () => {
    const h = horloge()
    let fins = 0
    const veille = veillerFin(() => (fins += 1), h.minuteries)
    h.avancer(5000)
    veille.envoye()
    // Un deuxième signal d'envoi ne pose pas une deuxième minuterie.
    veille.envoye()
    h.avancer(FIN_SECOURS - 1)
    expect(fins).toBe(0)
    h.avancer(1)
    expect(fins).toBe(1)
    h.avancer(ULTIME)
    expect(fins).toBe(1)
    expect(h.enAttente()).toBe(0)
  })

  it('ouvrent le musée au bout de ULTIME, même si rien n’a jamais été envoyé', () => {
    const h = horloge()
    let fins = 0
    veillerFin(() => (fins += 1), h.minuteries)
    h.avancer(ULTIME - 1)
    expect(fins).toBe(0)
    h.avancer(1)
    expect(fins).toBe(1)
  })

  it('se taisent une fois l’intro finie normalement, et ne relancent rien ensuite', () => {
    const h = horloge()
    let fins = 0
    const veille = veillerFin(() => (fins += 1), h.minuteries)
    veille.envoye()
    veille.arreter()
    veille.envoye()
    expect(h.enAttente()).toBe(0)
    h.avancer(ULTIME * 2)
    expect(fins).toBe(0)
  })

  it('survivent à une fin qui plante', () => {
    const h = horloge()
    veillerFin(() => {
      throw new Error('fin impossible')
    }, h.minuteries)
    expect(() => h.avancer(ULTIME)).not.toThrow()
  })
})

describe('un effet sans risque', () => {
  it('joue l’effet, et avale son erreur en la signalant', () => {
    let joue = false
    sansRisque(() => (joue = true))
    expect(joue).toBe(true)
    const erreurs: unknown[] = []
    expect(() =>
      sansRisque(
        () => {
          throw new Error('son indisponible')
        },
        (erreur) => erreurs.push(erreur),
      ),
    ).not.toThrow()
    expect(erreurs).toHaveLength(1)
  })
})

// L'intro entière, sans son décor : ce que l'écran recevrait.
function intro({ recherche = '', minute = 0, sonTouche = () => {} }: { recherche?: string; minute?: number; sonTouche?: (c: string) => void } = {}) {
  const h = horloge()
  const ecrits: string[] = []
  const allumees: (string | null)[] = []
  const fins: (string | null)[] = []
  const sons: string[] = []
  let reponses = 0
  const pilote = piloterIntro({
    recherche,
    minute,
    onFin: (saisie) => fins.push(saisie),
    repondre: () => (reponses += 1),
    ecrire: (texte) => ecrits.push(texte),
    allumer: (touche) => allumees.push(touche),
    jouer: (son) => sansRisque(son, () => sons.push('raté')),
    sonTouche: (c) => {
      sons.push(c)
      sonTouche(c)
    },
    sonEnvoi: () => sons.push('envoi'),
    minuteries: h.minuteries,
  })
  return { ...h, pilote, ecrits, allumees, fins, sons, reponses: () => reponses }
}

describe('l’intro, sans son décor', () => {
  afterEach(() => vi.useRealTimers())

  it('tape une demande de l’intro, l’envoie, passe à la réponse d’Obscura, et se termine une seule fois', () => {
    const i = intro({ minute: 1 })
    const arreter = i.pilote.demarrer()
    const plan = calendrier(DEMANDES[1])
    i.avancer(plan.envoi)
    expect(i.ecrits.at(-1)).toBe(DEMANDES[1])
    expect(i.pilote.envoyee()).toBe(DEMANDES[1])
    expect(i.reponses()).toBe(1)
    expect(i.allumees.at(-1)).toBe('entree')
    expect(i.sons.at(-1)).toBe('envoi')
    expect(i.sons).toHaveLength([...DEMANDES[1]].length + 1)
    i.pilote.finir()
    i.pilote.finir()
    expect(i.fins).toEqual([DEMANDES[1]])
    arreter()
    expect(i.enAttente()).toBe(0)
  })

  it('tape à la place une requête venue de l’adresse, nettoyée, presque aussitôt', () => {
    const i = intro({ recherche: '?requete=%20%20la%20raclette%20%20' })
    i.pilote.demarrer()
    i.avancer(calendrier('la raclette', ATTENTE_REQUETE).envoi)
    expect(i.pilote.envoyee()).toBe('la raclette')
  })

  it('passée avant l’envoi (Échap, « Passer l’intro ») : se termine sans requête, et la main se tait', () => {
    const i = intro()
    i.pilote.demarrer()
    i.avancer(ATTENTE + 400)
    const tapees = i.ecrits.length
    i.pilote.finir()
    expect(i.fins).toEqual([null])
    i.avancer(ULTIME * 2)
    expect(i.ecrits).toHaveLength(tapees)
    expect(i.pilote.envoyee()).toBeNull()
    expect(i.fins).toEqual([null])
    // Redémarrer une intro finie ne relance rien.
    i.pilote.demarrer()()
    i.avancer(ULTIME)
    expect(i.ecrits).toHaveLength(tapees)
  })

  it('ouvre le musée au plus tard FIN_SECOURS après l’envoi, si l’animation ne finit jamais', () => {
    const i = intro()
    i.pilote.demarrer()
    const envoi = calendrier(DEMANDES[0]).envoi
    i.avancer(envoi + FIN_SECOURS - 1)
    expect(i.fins).toEqual([])
    i.avancer(1)
    expect(i.fins).toEqual([DEMANDES[0]])
  })

  it('va au bout même si chaque son de touche plante', () => {
    const i = intro({
      sonTouche: () => {
        throw new Error('pas de son')
      },
    })
    i.pilote.demarrer()
    i.avancer(calendrier(DEMANDES[0]).envoi)
    expect(i.pilote.envoyee()).toBe(DEMANDES[0])
    expect(i.sons.filter((son) => son === 'raté')).toHaveLength([...DEMANDES[0]].length)
  })

  it('utilise les vraies minuteries du navigateur par défaut, et avertit dans la console si rien n’est précisé', () => {
    vi.useFakeTimers()
    let appels = 0
    const minuterie = minuteriesDuNavigateur.poser(() => (appels += 1), 100)
    minuteriesDuNavigateur.annuler(minuteriesDuNavigateur.poser(() => (appels += 10), 100))
    vi.advanceTimersByTime(100)
    expect(appels).toBe(1)
    expect(minuterie).toBeDefined()
    const avertissement = vi.spyOn(console, 'warn').mockImplementation(() => {})
    sansRisque(() => {
      throw new Error('son indisponible')
    })
    expect(avertissement).toHaveBeenCalledOnce()
    avertissement.mockRestore()
  })
})
