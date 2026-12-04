import { useEffect, useRef, type CSSProperties } from 'react'
import { isTouch } from '../../../lib/quality'
import { STOPS, typo } from '../data/stops'
import { ereTypo } from '../polices'
import { sonFait } from '../sfx'
import { useVisit } from '../state'
import { viseur } from '../trajet'

// Examiner une pièce de près. Deux morceaux :
// - <Viseur> : un bouton rond posé sur la sphère de verre, là où elle se trouve à l'écran. On clique la pièce elle-même.
// - <Examen> : une fois la caméra devant la pièce, ses « faits divers » s'affichent autour d'elle, un par un.
// Tout le contenu est dans la page (une liste), la scène 3D derrière reste décorative.

// Le temps entre deux faits, en secondes : assez pour lire l'accroche du précédent.
const CADENCE = 0.42
const DEPART = 0.75

// Chaque fait est une carte à collectionner : un gros plan de la pièce en pixel art, tiré de son rendu Blender
// (public/vignettes/<id>.png, quatre détails côte à côte), et le style de son époque : écran 8 bits jusqu'en 2014,
// étiquette imprimée jusqu'en 2026, hologramme ensuite. La carte « Déjà réel en 2026 » est dorée.
const vignettes = (id: string) => ({ '--vignettes': `url(${import.meta.env.BASE_URL}vignettes/${id}.png)` }) as CSSProperties

export function Viseur() {
  const active = useVisit((s) => s.active)
  const enRoute = useVisit((s) => s.enRoute)
  const examen = useVisit((s) => s.examen)
  const examiner = useVisit((s) => s.examiner)
  const stop = STOPS[active]
  const efface = useVisit((s) => (stop.kind === 'piece' ? s.etat[stop.piece.id] === 'efface' : false))
  const bouton = useRef<HTMLButtonElement>(null)
  const montre = stop.kind === 'piece' && !enRoute && !examen && !efface

  // Le bouton suit la pièce image par image, sans passer par React.
  useEffect(() => {
    if (!montre) return
    let image = 0
    const suivre = () => {
      const element = bouton.current
      if (element) {
        const diametre = Math.max(88, viseur.rayon * window.innerHeight * 2.05)
        element.style.width = element.style.height = `${diametre}px`
        element.style.transform = `translate(${viseur.x * window.innerWidth - diametre / 2}px, ${viseur.y * window.innerHeight - diametre / 2}px)`
        element.dataset.visible = String(viseur.visible)
      }
      image = requestAnimationFrame(suivre)
    }
    image = requestAnimationFrame(suivre)
    return () => cancelAnimationFrame(image)
  }, [montre])

  if (!montre) return null
  return (
    // Caché aux lecteurs d'écran et au clavier : le cartel a déjà son bouton « Examiner de près ».
    <button ref={bouton} type="button" tabIndex={-1} aria-hidden onClick={examiner} className="viseur print:hidden" data-visible="false">
      <span className="viseur-mot etiquette">Examiner</span>
    </button>
  )
}

export default function Examen() {
  const active = useVisit((s) => s.active)
  const examen = useVisit((s) => s.examen)
  const quitter = useVisit((s) => s.quitterExamen)
  const retour = useRef<HTMLButtonElement>(null)
  const stop = STOPS[active]
  const piece = stop.kind === 'piece' ? stop.piece : null
  const ouvert = examen && piece !== null
  const total = piece ? piece.faits.length + (piece.kind === 'souvenir' ? 1 : 0) : 0

  // À l'ouverture : le bouton de retour prend le focus, Échap ramène à bord, et chaque fait sonne en apparaissant.
  useEffect(() => {
    if (!ouvert || !piece) return
    retour.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        quitter()
      }
    }
    window.addEventListener('keydown', onKey)
    const notes = Array.from({ length: total }, (_, i) =>
      window.setTimeout(() => {
        if (useVisit.getState().son) sonFait(i, piece.year)
      }, (DEPART + i * CADENCE) * 1000),
    )
    const station = useVisit.getState().active
    return () => {
      window.removeEventListener('keydown', onKey)
      notes.forEach((note) => window.clearTimeout(note))
      // De retour à bord devant la même pièce : le focus revient sur le bouton qui avait ouvert l'examen.
      requestAnimationFrame(() => {
        const visit = useVisit.getState()
        if (visit.active === station && !visit.enRoute) document.querySelector<HTMLButtonElement>('.bouton-examiner')?.focus({ preventScroll: true })
      })
    }
  }, [ouvert, piece, total, quitter])

  if (!ouvert || !piece) return null
  const souvenir = piece.kind === 'souvenir'
  const delai = (i: number) => ({ '--delai': `${DEPART + i * CADENCE}s`, '--detail': i }) as CSSProperties

  return (
    <section className="examen print:hidden" aria-labelledby="titre-examen" data-ere={ereTypo(piece.year)}>
      <header className="examen-tete">
        <p className="etiquette text-paper/65">
          {piece.year} <span aria-hidden>·</span> <span className={souvenir ? 'text-signal' : undefined}>{souvenir ? 'Souvenir imaginé' : 'Archive, réel'}</span>
        </p>
        <h2 id="titre-examen" className="police-ere font-display text-[1.35rem] leading-tight wide:text-[1.7rem]">
          {typo(piece.title)}
        </h2>
      </header>

      <ul className="faits" aria-label={souvenir ? 'Éclats de ce souvenir' : 'Faits divers sur cette pièce'} style={vignettes(piece.id)}>
        {piece.faits.map((fait, i) => (
          <li key={fait.titre} className="fait" style={delai(i)}>
            <span aria-hidden className="fait-detail" />
            <span aria-hidden className="fait-numero etiquette">
              Détail {i + 1}/{piece.faits.length}
            </span>
            <strong className="fait-titre font-display">{typo(fait.titre)}</strong>
            <span className="fait-texte">{typo(fait.texte)}</span>
            {fait.source && (
              <a href={fait.source.url} target="_blank" rel="noreferrer noopener" className="fait-source">
                Source : {fait.source.label}
              </a>
            )}
          </li>
        ))}
        {piece.kind === 'souvenir' && (
          <li className="fait fait-reel" style={delai(piece.faits.length)}>
            <strong className="fait-titre etiquette text-signal">Déjà réel en 2026</strong>
            <span className="fait-texte">{typo(piece.seed.text)}</span>
            <a href={piece.seed.source.url} target="_blank" rel="noreferrer noopener" className="fait-source">
              Source : {piece.seed.source.label}
            </a>
          </li>
        )}
      </ul>

      <footer className="examen-pied">
        <button ref={retour} type="button" onClick={quitter} className="bouton-barre border-paper/50!">
          <span aria-hidden>← </span>Revenir à bord
        </button>
        <p aria-hidden className="etiquette text-paper/50">
          {isTouch ? 'Glissez pour tourner autour' : 'Bougez la souris pour tourner autour'} <span className="hidden wide:inline">· Échap pour revenir</span>
        </p>
      </footer>
    </section>
  )
}
