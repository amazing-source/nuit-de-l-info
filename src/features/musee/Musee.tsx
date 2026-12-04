import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import ErrorBoundary from '../../components/ErrorBoundary'
import { isTouch, useQuality } from '../../lib/quality'
import { anneeA, stationDemandee, STOPS, type Stop } from './data/stops'
import { musique, musiquePermise, noterGeste, sonArrivee, sonDuTrajet } from './sfx'
import { useVisit } from './state'
import { useVisiteGuidee } from './tour'
import { avancer, gallery, partirVers, pas, regard, trajet } from './trajet'
import { dansLePresent } from './porte'
import { suivreEblouissement } from './traversee'
import Barre from './ui/Barre'
import Cartel from './ui/Cartel'
import Plan from './ui/Plan'
import Examen, { Viseur } from './ui/Examen'
import Intro, { IntroSautee } from './ui/Intro'
import Chargement from './ui/Chargement'
import { introVoulue } from './intro'
import Present from './ui/Present'
import Seuil from './ui/Seuil'
import Sortie from './ui/Sortie'

// Toute la 3D (three.js, la voie, les pièces) est dans un chunk séparé, chargé après le texte.
const Galerie3D = lazy(() => import('./scene/Galerie3D'))

// /?texte : tout le musée sur une seule page à lire, sans 3D et sans chrono.
const versionTexte = new URLSearchParams(window.location.search).has('texte')

// L'écran qui blanchit quand on franchit la porte du présent. Il vit hors du panneau de la station,
// qui s'efface pendant le trajet : c'est justement là qu'on doit le voir.
function Eblouissement() {
  const voile = useRef<HTMLDivElement>(null)
  useEffect(() => suivreEblouissement(() => voile.current), [])
  return <div ref={voile} aria-hidden className="eblouissement print:hidden" />
}

// Le musée se visite à bord d'une embarcation sur rails (Trajet). Tout son contenu existe aussi
// en version texte : le même HTML, les mêmes cartels, sans rien avoir à piloter.
export default function Musee() {
  return versionTexte ? <VersionTexte /> : <Trajet />
}

// La section HTML d'une station : c'est elle qui porte le contenu, la scène 3D ne fait que l'accompagner.
function Etape({ stop, index }: { stop: Stop; index: number }) {
  if (stop.kind === 'piece') {
    const numero = STOPS.slice(0, index + 1).filter((s) => s.kind === 'piece').length
    return <Cartel stop={stop} index={index} numero={numero} />
  }
  if (stop.kind === 'seuil') return <Seuil />
  if (stop.kind === 'present') return <Present />
  // En version texte, il n'y a pas de porte à franchir : on lit tout de suite ce qu'on rapporte.
  return <Sortie directe={versionTexte} />
}

// L'horloge des souvenirs. Elle vit dans la page, pas dans la scène 3D : le musée marche aussi sans WebGL.
function useHorloge() {
  useEffect(() => {
    let dernier = performance.now()
    const id = window.setInterval(() => {
      const maintenant = performance.now()
      // Plafonné : un onglet laissé en arrière-plan ne fait pas tout disparaître au retour.
      const dt = Math.min((maintenant - dernier) / 1000, 0.5)
      dernier = maintenant
      useVisit.getState().tick(dt)
    }, 200)
    return () => window.clearInterval(id)
  }, [])
}

function Trajet() {
  const tier = useQuality((s) => s.tier)
  const active = useVisit((s) => s.active)
  const enRoute = useVisit((s) => s.enRoute)
  const examen = useVisit((s) => s.examen)
  const message = useVisit((s) => s.message)
  const son = useVisit((s) => s.son)
  const paused = useQuality((s) => s.paused)
  useVisiteGuidee()
  useHorloge()

  // D'abord l'écran de chargement, à chaque visite (sans navigateur, pour les tests, il n'y en a pas).
  const [chargement, setChargement] = useState(
    () => typeof document !== 'undefined' && !new URLSearchParams(window.location.search).has('sanschargement'),
  )
  const finChargement = useCallback(() => setChargement(false), [])
  // Puis l'intro : une requête s'écrit toute seule à Obscura, qui nous projette à l'entrée du musée. À chaque chargement.
  const [intro, setIntro] = useState(() => introVoulue(window.location.search, typeof document !== 'undefined'))
  const introOuverte = useRef(intro)
  introOuverte.current = intro || chargement
  const finIntro = useCallback((saisie: string | null) => {
    if (saisie !== null) useVisit.getState().entrer(saisie)
    setIntro(false)
  }, [])

  // La musique démarre au premier geste du visiteur (un navigateur la refuse avant), suit le réglage « Son »,
  // et se tait pendant une pause ou quand l'onglet n'est plus à l'écran.
  // Le premier geste est retenu d'un rendu à l'autre : sinon, rallumer le son ne relancerait pas la musique.
  const geste = useRef(false)
  useEffect(() => {
    const accorder = () =>
      musique(
        musiquePermise({
          geste: geste.current,
          son: useVisit.getState().son,
          pause: useQuality.getState().paused,
          cache: document.hidden,
          intro: introOuverte.current,
        }),
      )
    const premierGeste = () => {
      geste.current = true
      noterGeste()
      accorder()
    }
    accorder()
    window.addEventListener('pointerdown', premierGeste)
    window.addEventListener('keydown', premierGeste)
    document.addEventListener('visibilitychange', accorder)
    return () => {
      window.removeEventListener('pointerdown', premierGeste)
      window.removeEventListener('keydown', premierGeste)
      document.removeEventListener('visibilitychange', accorder)
      musique(false)
    }
  }, [son, paused, intro, chargement])

  // Le CSS s'adapte au niveau de qualité (le grain disparaît en mode sobre), et la page ne défile pas pendant le trajet.
  useEffect(() => {
    document.documentElement.dataset.tier = tier
  }, [tier])
  useEffect(() => {
    document.documentElement.classList.add('trajet')
    return () => document.documentElement.classList.remove('trajet')
  }, [])

  // Une station demandée dans l'adresse (un lien donné par le serveur MCP) : on y part dès que le musée est ouvert.
  useEffect(() => void (!chargement && !intro && partirVers(stationDemandee(window.location.search))), [chargement, intro])

  // L'embarcation avance ici, image par image. La scène 3D lit sa position ; l'interface suit la station atteinte.
  useEffect(() => {
    let frame = 0
    let dernier = performance.now()
    const boucle = (maintenant: number) => {
      const dt = Math.min((maintenant - dernier) / 1000, 0.05)
      dernier = maintenant
      const roule = avancer(dt)
      const visit = useVisit.getState()
      const station = Math.round(gallery.focus)
      if (station !== visit.active) visit.setActive(station)
      // La porte du présent est franchie quand l'embarcation s'est arrêtée derrière l'anneau.
      const present = dansLePresent(trajet.franchit, roule)
      if (present !== visit.franchi) visit.setFranchi(present)
      if (roule !== visit.enRoute) {
        visit.setEnRoute(roule)
        // On vient de s'arrêter devant une pièce : sa note.
        const arret = STOPS[station]
        if (!roule && arret.kind === 'piece' && visit.son && !useQuality.getState().paused) sonArrivee(arret.piece.year)
      }
      // Le roulement et le tic des années suivent l'embarcation ; la pause et le réglage « Son » les coupent.
      sonDuTrajet(Math.abs(trajet.v), anneeA(gallery.focus), visit.son && !useQuality.getState().paused)
      frame = requestAnimationFrame(boucle)
    }
    frame = requestAnimationFrame(boucle)
    return () => cancelAnimationFrame(frame)
  }, [])

  // Clavier : flèches pour passer d'une station à l'autre. Souris ou doigt : tourner la tête.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Pendant l'intro, le clavier sert à écrire à Obscura, pas à conduire.
      if (introOuverte.current) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      // Pas quand on écrit dans un champ ou qu'une boîte de dialogue est ouverte.
      if (event.target instanceof Element && event.target.closest('input, textarea, select, dialog')) return
      // E : examiner la pièce devant laquelle on est arrêté, ou revenir à bord.
      if (event.key === 'e' || event.key === 'E') {
        const visit = useVisit.getState()
        if (visit.examen) visit.quitterExamen()
        else visit.examiner()
        return
      }
      const sens =
        event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'PageDown'
          ? 1
          : event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'PageUp'
            ? -1
            : 0
      if (!sens) return
      event.preventDefault()
      const visit = useVisit.getState()
      // Pendant l'examen d'une pièce, les flèches ramènent d'abord à bord.
      if (visit.examen) visit.quitterExamen()
      // Le visiteur reprend la main : la visite guidée s'arrête.
      if (visit.visite.enCours) visit.arreterVisite()
      // On part de la station déjà visée : plusieurs appuis rapides font avancer d'autant de stations.
      // Arrêté à la sortie, un pas de plus franchit la porte.
      pas(sens)
    }
    let doigt: { x: number; y: number } | null = null
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        regard.x = (event.clientX / window.innerWidth) * 2 - 1
        regard.y = (event.clientY / window.innerHeight) * 2 - 1
      } else if (doigt) {
        // Au doigt : on fait glisser pour tourner la tête, et elle reste où on l'a laissée.
        regard.x = Math.max(-1, Math.min(1, regard.x - ((event.clientX - doigt.x) / window.innerWidth) * 2.4))
        regard.y = Math.max(-1, Math.min(1, regard.y - ((event.clientY - doigt.y) / window.innerHeight) * 2.4))
        doigt = { x: event.clientX, y: event.clientY }
      }
    }
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') doigt = { x: event.clientX, y: event.clientY }
    }
    const onUp = () => {
      doigt = null
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    window.addEventListener('pointercancel', onUp, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  const poster = <div className="poster absolute inset-0" />

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-0 print:hidden">
        <ErrorBoundary fallback={poster}>
          <Suspense fallback={poster}>
            <Galerie3D />
          </Suspense>
        </ErrorBoundary>
      </div>
      <div aria-hidden className="grain print:hidden" />

      {/* La scène 3D se charge derrière l'intro ; la page du musée n'apparaît qu'à la fin de la plongée. */}
      {chargement ? (
        <Chargement onFin={finChargement} />
      ) : intro ? (
        // Si l'intro plantait, le visiteur arriverait quand même dans le musée, jamais devant une page vide.
        <ErrorBoundary fallback={<IntroSautee onFin={finIntro} />} raison="Intro passée après une erreur :">
          <Intro onFin={finIntro} />
        </ErrorBoundary>
      ) : (
        <>
          <Barre />

          <main className="relative z-10">
            {/* Une station à la fois. Pendant le trajet, le cartel s'efface pour laisser voir la voie. */}
            <div
              key={active}
              data-genre={STOPS[active].kind}
              className={`etape ${enRoute ? 'en-route' : ''} ${examen ? 'en-examen' : ''}`}
              inert={examen}
            >
              <Etape stop={STOPS[active]} index={active} />
            </div>
            {/* Cliquer la pièce, ou le bouton du cartel, pour l'examiner de près avec ses faits divers. */}
            <Viseur />
            <Examen />
            <Eblouissement />
          </main>

          <p aria-hidden className="aide-conduite etiquette print:hidden">
            {isTouch
              ? 'Glissez pour regarder autour de vous · touchez une pièce pour l’examiner'
              : 'Flèches ← → pour changer de station · E ou un clic sur la pièce pour l’examiner'}
          </p>

          <Plan />
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </>
  )
}

function VersionTexte() {
  const message = useVisit((s) => s.message)
  // Version texte : on lit à son rythme, rien ne s'efface.
  useEffect(() => {
    if (!useVisit.getState().sansChrono) useVisit.getState().toggleSansChrono()
  }, [])

  return (
    <div className="version-texte">
      <div aria-hidden className="poster fixed inset-0 -z-10 print:hidden" />
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-4 wide:px-14 wide:py-6 print:hidden">
        <p className="etiquette text-paper/80">Souvenirs du futur · version texte</p>
        <a href="." className="bouton-barre inline-flex items-center">
          Visite à bord
        </a>
      </header>
      <main className="relative z-10">
        <h1 className="px-5 font-display text-5xl font-light wide:px-14 wide:text-7xl print:hidden">
          Souvenirs <em className="italic">du futur</em>
        </h1>
        <p className="mt-3 px-5 font-display text-xl text-paper/80 italic wide:px-14 print:hidden">
          Le musée des réussites de l'Humanité, 2006 → 2046
        </p>
        {STOPS.map((stop, index) => (stop.kind === 'seuil' ? null : <Etape key={stop.key} stop={stop} index={index} />))}
      </main>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  )
}
