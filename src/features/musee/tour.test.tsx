import { afterEach, describe, expect, it, vi } from 'vitest'
import { monter } from '../../test/fibre'
import { fauxNavigateur } from '../../test/navigateur'

// La visite guidée est un hook React : on le fait tourner dans une petite sonde montée sans écran.
// Le temps est simulé (minuteurs et horloge) : on avance de vingt secondes sans attendre vingt secondes.

type Enonce = { text: string; voice?: { lang: string }; lang?: string; onend?: () => void; onerror?: () => void }

// Une fausse synthèse vocale : elle note les phrases qu'on lui fait dire, sans rien dire.
function fausseSynthese(langues: string[]) {
  const dites: Enonce[] = []
  const synth = {
    annulations: 0,
    getVoices: () => langues.map((lang) => ({ lang, name: `voix ${lang}` })),
    speak: (enonce: Enonce) => dites.push(enonce),
    cancel: () => synth.annulations++,
  }
  return { synth, dites }
}

type Ecouteur = (event: { key: string }) => void

// `langues` : les voix du navigateur ; null = pas de synthèse vocale du tout.
async function charger({ langues = ['en-US', 'fr-FR'] as string[] | null } = {}) {
  fauxNavigateur()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const ecouteurs = new Map<string, Ecouteur>()
  const parole = langues ? fausseSynthese(langues) : null
  // Le faux navigateur n'a ni minuteurs ni écouteurs : on lui prête ceux de Node, que le temps simulé contrôle.
  Object.assign(window, {
    setTimeout: (rappel: () => void, ms: number) => globalThis.setTimeout(rappel, ms),
    clearTimeout: (minuteur: number) => globalThis.clearTimeout(minuteur),
    addEventListener: (type: string, rappel: Ecouteur) => ecouteurs.set(type, rappel),
    removeEventListener: (type: string, rappel: Ecouteur) => {
      if (ecouteurs.get(type) === rappel) ecouteurs.delete(type)
    },
    speechSynthesis: parole?.synth,
  })
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string
      constructor(text: string) {
        this.text = text
      }
    },
  )
  const [{ useVisiteGuidee }, { useVisit }, { trajet }, stops, { act }] = await Promise.all([
    import('./tour'),
    import('./state'),
    import('./trajet'),
    import('./data/stops'),
    import('@react-three/fiber'),
  ])
  function Sonde() {
    useVisiteGuidee()
    return null
  }
  const vue = await monter(<Sonde />)
  // Ce que fait la page (arriver à une station, appuyer sur un bouton) et le temps qui passe, vus par React.
  const faire = (geste: () => void) => act(async () => geste())
  const attendre = (ms: number) =>
    act(async () => {
      vi.advanceTimersByTime(ms)
    })
  // L'embarcation arrive à la station visée : la page met alors à jour la station active.
  const arriver = () => faire(() => useVisit.getState().setActive(trajet.cible))
  return { ...vue, useVisit, trajet, ...stops, ecouteurs, parole, faire, attendre, arriver }
}

// Le temps de lecture silencieuse d'un texte : environ trois mots par seconde, entre 6 et 22 secondes.
const lecture = (texte: string) => Math.min(22000, Math.max(6000, texte.split(/\s+/).length * 330))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('la visite guidée', () => {
  it('ne fait rien tant qu’on ne l’a pas lancée', async () => {
    const { trajet, attendre, demonter } = await charger()
    await attendre(60000)
    expect(trajet.cible).toBe(0)
    await demonter()
  })

  it('passe par toutes les stations, de la première pièce à la sortie, puis rend la main', async () => {
    const { useVisit, trajet, faire, attendre, arriver, demonter, SORTIE } = await charger()
    await faire(() => useVisit.getState().demarrerVisite())
    const parcours: number[] = []
    for (let tour = 0; tour < SORTIE + 2 && useVisit.getState().visite.enCours; tour++) {
      parcours.push(trajet.cible)
      await arriver()
      // L'attente avant de parler, puis la lecture la plus longue possible.
      await attendre(400 + 22000)
    }
    expect(parcours).toEqual(Array.from({ length: SORTIE }, (_, i) => i + 1))
    expect(useVisit.getState().visite.enCours).toBe(false)
    await demonter()
  })

  it('reprend là où se trouve le visiteur, pas au début', async () => {
    const { useVisit, trajet, faire, demonter, PRESENT } = await charger()
    await faire(() => useVisit.getState().setActive(PRESENT))
    await faire(() => useVisit.getState().demarrerVisite())
    expect(trajet.cible).toBe(PRESENT)
    await demonter()
  })

  it('ne s’arrête qu’aux pièces du thème choisi, au présent et à la sortie', async () => {
    const { useVisit, trajet, faire, attendre, arriver, demonter, STOPS, PRESENT, SORTIE } = await charger()
    await faire(() => useVisit.getState().setVisite({ theme: 'planete' }))
    await faire(() => useVisit.getState().demarrerVisite())
    const parcours: number[] = []
    for (let tour = 0; tour < SORTIE + 2 && useVisit.getState().visite.enCours; tour++) {
      parcours.push(trajet.cible)
      await arriver()
      await attendre(400 + 22000)
    }
    const duTheme = STOPS.flatMap((stop, index) => (stop.kind === 'piece' && stop.piece.theme === 'planete' ? [index] : []))
    // Le thème a des pièces des deux côtés du présent : la visite les enchaîne dans l'ordre, sans rien d'autre.
    expect(duTheme.some((index) => index < PRESENT) && duTheme.some((index) => index > PRESENT)).toBe(true)
    expect(parcours).toEqual([...duTheme, PRESENT, SORTIE].sort((a, b) => a - b))
    expect(useVisit.getState().visite.enCours).toBe(false)
    await demonter()
  })

  it('attend que l’embarcation soit arrivée avant de lire, et lit au moins six secondes', async () => {
    const { useVisit, trajet, faire, attendre, arriver, demonter } = await charger()
    await faire(() => useVisit.getState().demarrerVisite())
    expect(trajet.cible).toBe(1)
    await faire(() => useVisit.getState().setEnRoute(true))
    await attendre(19000)
    expect(trajet.cible).toBe(1)
    await arriver()
    await faire(() => useVisit.getState().setEnRoute(false))
    await attendre(5900)
    expect(trajet.cible).toBe(1)
    await attendre(16500)
    expect(trajet.cible).toBe(2)
    await demonter()
  })

  it('n’attend pas plus de vingt secondes une embarcation qui n’arrive pas', async () => {
    const { useVisit, trajet, faire, attendre, demonter } = await charger()
    await faire(() => useVisit.getState().demarrerVisite())
    // Personne ne met la station à jour : au bout de vingt secondes, la lecture commence quand même.
    await attendre(20000 + 5999)
    expect(trajet.cible).toBe(1)
    await attendre(16001)
    expect(trajet.cible).toBe(2)
    await demonter()
  })

  it('sans voix, laisse le temps de lire : plus le texte est long, plus elle reste', async () => {
    const { useVisit, trajet, faire, attendre, arriver, demonter, STOPS, PRESENT } = await charger({ langues: null })
    // Le présent a un texte court : le minimum de six secondes.
    await faire(() => useVisit.getState().setActive(PRESENT))
    await faire(() => useVisit.getState().setVisite({ voix: true }))
    await faire(() => useVisit.getState().demarrerVisite())
    await attendre(400 + 5999)
    expect(trajet.cible).toBe(PRESENT)
    await attendre(1)
    expect(trajet.cible).toBe(PRESENT + 1)
    // Le premier souvenir : l'audioguide lit l'année, le titre, le cartel, l'histoire et la graine déjà réelle.
    const stop = STOPS[PRESENT + 1]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'souvenir') throw new Error('un souvenir est attendu après le présent')
    const p = stop.piece
    const duree = lecture(`${p.year}. ${p.title}. ${p.cartel} ${p.story} Déjà réel en 2026. ${p.seed.text}`)
    expect(duree).toBeGreaterThan(6000)
    await arriver()
    await attendre(400 + duree - 1)
    expect(trajet.cible).toBe(PRESENT + 1)
    await attendre(1)
    expect(trajet.cible).toBe(PRESENT + 2)
    await demonter()
  })

  it('avec une voix française, dit le texte phrase par phrase et repart à la fin de la dernière', async () => {
    const { useVisit, trajet, faire, attendre, arriver, demonter, parole, PRESENT } = await charger()
    await faire(() => useVisit.getState().setActive(PRESENT))
    await faire(() => useVisit.getState().setVisite({ voix: true }))
    await faire(() => useVisit.getState().demarrerVisite())
    await attendre(400)
    const { synth, dites } = parole!
    expect(synth.annulations).toBe(1)
    expect(dites.map((enonce) => enonce.text)).toEqual([
      '2026.',
      'Vous êtes ici.',
      'Derrière vous, vingt ans de réussites bien réelles.',
      'Devant vous, nos souvenirs du futur.',
    ])
    // La voix française, pas la première venue.
    expect(dites.every((enonce) => enonce.voice?.lang === 'fr-FR' && enonce.lang === 'fr-FR')).toBe(true)
    expect(dites.slice(0, -1).every((enonce) => !enonce.onend)).toBe(true)
    // Tant que la voix parle, on reste, même longtemps.
    await attendre(60000)
    expect(trajet.cible).toBe(PRESENT)
    await faire(() => dites.at(-1)!.onend!())
    await attendre(899)
    expect(trajet.cible).toBe(PRESENT)
    await attendre(1)
    expect(trajet.cible).toBe(PRESENT + 1)
    // Le souvenir suivant : sa graine déjà réelle fait partie de ce qui est dit. Une erreur de la voix ne bloque pas la visite.
    await arriver()
    await attendre(400)
    const dit = dites.slice(4).map((enonce) => enonce.text).join(' ')
    expect(dit).toContain('Déjà réel en 2026.')
    await faire(() => dites.at(-1)!.onerror!())
    await attendre(900)
    expect(trajet.cible).toBe(PRESENT + 2)
    await demonter()
  })

  it('sans voix française, continue au rythme de la lecture, sans rien dire', async () => {
    const { useVisit, trajet, faire, attendre, demonter, parole, PRESENT } = await charger({ langues: ['en-US'] })
    await faire(() => useVisit.getState().setActive(PRESENT))
    await faire(() => useVisit.getState().setVisite({ voix: true }))
    await faire(() => useVisit.getState().demarrerVisite())
    await attendre(400 + 6000)
    expect(parole!.dites).toHaveLength(0)
    expect(trajet.cible).toBe(PRESENT + 1)
    await demonter()
  })

  it('s’arrête avec Échap, et seulement avec Échap', async () => {
    const { useVisit, trajet, faire, attendre, demonter, ecouteurs, parole } = await charger()
    await faire(() => useVisit.getState().demarrerVisite())
    const touche = ecouteurs.get('keydown')!
    await faire(() => touche({ key: 'Enter' }))
    expect(useVisit.getState().visite.enCours).toBe(true)
    await faire(() => touche({ key: 'Escape' }))
    expect(useVisit.getState().visite.enCours).toBe(false)
    // Tout est rangé : plus d'écouteur, la voix se tait, et l'embarcation ne repart plus toute seule.
    expect(ecouteurs.has('keydown')).toBe(false)
    expect(parole!.synth.annulations).toBe(1)
    await attendre(60000)
    expect(trajet.cible).toBe(1)
    await demonter()
  })

  it('s’arrête quand on quitte la page', async () => {
    const { useVisit, trajet, faire, attendre, demonter, ecouteurs } = await charger()
    await faire(() => useVisit.getState().demarrerVisite())
    await demonter()
    expect(ecouteurs.has('keydown')).toBe(false)
    await attendre(60000)
    expect(trajet.cible).toBe(1)
  })
})
