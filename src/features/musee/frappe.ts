import { demandeDe, nettoyer, requeteDe, rythme, toucheDe } from './intro'

// La main qui tape la requête au tout début de l'intro, et les filets qui empêchent l'intro de se figer.
// C'est le premier abord du site : si la frappe ne part pas, l'intro reste figée et tout le musée reste caché derrière.
// Le visiteur ne tape pas lui-même (décision de Dilan, 4 décembre) : aucune touche ne peut donc arrêter la main.
// Les règles, toutes vérifiées dans frappe.test.ts :
// - la main part ATTENTE ms après l'ouverture, tape la demande lettre par lettre, puis l'envoie ;
// - la demande ne part qu'une fois, et une erreur (affichage, son) n'arrête jamais la suite ;
// - si une minuterie se perd, un filet envoie la demande peu après la fin prévue de la frappe ;
// - après l'envoi, le musée s'ouvre au plus tard FIN_SECOURS plus tard, et l'intro ne dure jamais plus de ULTIME.
// Le temps passe par `minuteries` : les tests le remplacent par une horloge factice.

// Le temps de lire la question à l'écran avant que la main ne commence à taper.
export const ATTENTE = 1000
// Avec une requête venue de l'adresse (un lien donné par le serveur MCP), la main part presque aussitôt.
export const ATTENTE_REQUETE = 700
// Entre la dernière lettre et l'envoi : le temps de voir la phrase finie.
export const POSE = 650
// Le filet passe ce temps après la fin prévue de la frappe.
export const MARGE = 5000
// Après l'envoi, le musée s'ouvre au plus tard au bout de FIN_SECOURS, même si une animation cale ;
// et l'intro entière ne dure jamais plus de ULTIME.
export const FIN_SECOURS = 25_000
export const ULTIME = 120_000

export type Minuteries = { poser: (action: () => void, delai: number) => unknown; annuler: (minuterie: unknown) => void }

export const minuteriesDuNavigateur: Minuteries = {
  poser: (action, delai) => setTimeout(action, delai),
  annuler: (minuterie) => clearTimeout(minuterie as ReturnType<typeof setTimeout>),
}

const avertir = (erreur: unknown) => console.warn('Intro :', erreur)

// Joue un son, ou tout autre effet secondaire, sans risque : s'il échoue, l'intro continue.
export function sansRisque(action: () => unknown, signaler: (erreur: unknown) => void = avertir) {
  try {
    action()
  } catch (erreur) {
    signaler(erreur)
  }
}

// Quand part chaque lettre, et la demande, en millisecondes depuis l'ouverture de l'intro.
export function calendrier(demande: string, attente = ATTENTE) {
  let t = attente
  const lettres = rythme(demande).map((delai) => (t += delai))
  return { lettres, envoi: t + POSE, filet: t + POSE + MARGE }
}

export function piloterFrappe({
  demande,
  attente = ATTENTE,
  taper,
  envoyer,
  minuteries = minuteriesDuNavigateur,
  signaler = avertir,
}: {
  // Ce que la main tape.
  demande: string
  attente?: number
  // Une lettre de plus : le texte déjà tapé, et la touche du clavier dessiné qui s'allume.
  taper: (texte: string, touche: string | null) => void
  // La demande part : appelé une seule fois.
  envoyer: (texte: string) => void
  minuteries?: Minuteries
  signaler?: (erreur: unknown) => void
}): { arreter: () => void } {
  let fini = false
  const posees: unknown[] = []
  const toutAnnuler = () => {
    posees.forEach((minuterie) => minuteries.annuler(minuterie))
    posees.length = 0
  }
  const envoyerUneFois = () => {
    if (fini) return
    fini = true
    toutAnnuler()
    sansRisque(() => envoyer(demande), signaler)
  }
  // Une minuterie qui ne peut pas casser la chaîne : si son action échoue, la demande part tout de suite.
  const poser = (action: () => void, quand: number) => {
    posees.push(
      minuteries.poser(() => {
        if (fini) return
        try {
          action()
        } catch (erreur) {
          signaler(erreur)
          envoyerUneFois()
        }
      }, quand),
    )
  }

  const caracteres = [...demande]
  const { lettres, envoi, filet } = calendrier(demande, attente)
  lettres.forEach((quand, i) => poser(() => taper(caracteres.slice(0, i + 1).join(''), toucheDe(caracteres[i])), quand))
  poser(envoyerUneFois, envoi)
  poser(envoyerUneFois, filet)

  return {
    arreter() {
      fini = true
      toutAnnuler()
    },
  }
}

export type Veille = { envoye: () => void; arreter: () => void }

// Les deux filets de toute l'intro : au plus FIN_SECOURS entre l'envoi et l'ouverture du musée, au plus ULTIME en tout.
// `finir` n'est appelé qu'une fois, et jamais après `arreter`.
export function veillerFin(finir: () => void, minuteries: Minuteries = minuteriesDuNavigateur): Veille {
  let fini = false
  let apresEnvoi: unknown = null
  let ultime: unknown = null
  const arreter = () => {
    fini = true
    minuteries.annuler(ultime)
    if (apresEnvoi !== null) minuteries.annuler(apresEnvoi)
  }
  const terminer = () => {
    if (fini) return
    arreter()
    sansRisque(finir)
  }
  ultime = minuteries.poser(terminer, ULTIME)
  return {
    envoye() {
      if (!fini && apresEnvoi === null) apresEnvoi = minuteries.poser(terminer, FIN_SECOURS)
    },
    arreter,
  }
}

export type Intro = {
  // Lance la main et les filets ; renvoie de quoi tout arrêter (le composant se démonte).
  demarrer: () => () => void
  // La fin de l'intro, une seule fois, quel que soit le chemin : fin du défilé, Échap, « Passer », ou un filet.
  finir: () => void
  // La requête partie, ou null tant qu'elle n'est pas partie.
  envoyee: () => string | null
}

// L'intro sans son décor : qui tape quoi, quand la requête part, et la fin unique. ui/Intro.tsx ne fait que l'afficher.
export function piloterIntro({
  recherche,
  minute,
  onFin,
  repondre,
  ecrire,
  allumer,
  jouer,
  sonTouche,
  sonEnvoi,
  minuteries = minuteriesDuNavigateur,
}: {
  // L'adresse de la page (une requête peut y venir du serveur MCP) et la minute (elle choisit la demande).
  recherche: string
  minute: number
  onFin: (saisie: string | null) => void
  // La requête est partie : l'écran passe à la réponse d'Obscura.
  repondre: () => void
  // Ce que montre le champ.
  ecrire: (texte: string) => void
  allumer: (touche: string | null) => void
  // Joue un son s'il est permis, sans risque.
  jouer: (son: () => unknown) => void
  sonTouche: (caractere: string) => void
  sonEnvoi: () => void
  minuteries?: Minuteries
}): Intro {
  let envoyee: string | null = null
  let fini = false
  let veille: Veille | null = null
  let main: { arreter: () => void } | null = null
  const arreter = () => {
    main?.arreter()
    veille?.arreter()
  }
  const finir = () => {
    if (fini) return
    fini = true
    arreter()
    onFin(envoyee)
  }
  // La requête part : la suite démarre d'abord, le son ensuite (il ne peut donc rien empêcher).
  const envoyer = (requete: string) => {
    if (envoyee !== null || fini) return
    envoyee = nettoyer(requete)
    repondre()
    ecrire(envoyee)
    veille?.envoye()
    allumer('entree')
    jouer(sonEnvoi)
  }
  return {
    demarrer() {
      if (fini) return () => {}
      const venue = requeteDe(recherche)
      veille = veillerFin(finir, minuteries)
      main = piloterFrappe({
        demande: venue ?? demandeDe(minute),
        attente: venue ? ATTENTE_REQUETE : ATTENTE,
        taper: (tape, touche) => {
          ecrire(tape)
          allumer(touche)
          jouer(() => sonTouche([...tape].at(-1) ?? ''))
        },
        envoyer,
        minuteries,
      })
      return arreter
    },
    finir,
    envoyee: () => envoyee,
  }
}
