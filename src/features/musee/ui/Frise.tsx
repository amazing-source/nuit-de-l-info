import { useEffect, useRef } from 'react'
import { MAINTENANT, STOPS, typo, type Stop } from '../data/stops'
import { epoqueDe } from '../epoques'
import { useVisit } from '../state'
import { anneeDuTrajet } from '../porte'
import { ereTypo } from '../polices'
import { allerA, gallery, trajet } from '../trajet'

// La frise du temps : toutes les stations sur une ligne, de 2006 à 2046.
// On y voit où est l'embarcation, et on clique une station pour y aller directement, sans suivre l'ordre.
// Pendant le trajet, un grand compteur affiche l'année que l'on traverse, et sous lui le nom de l'époque, à sa couleur.

function etiquette(stop: Stop) {
  if (stop.kind === 'piece') return String(stop.piece.year)
  if (stop.kind === 'seuil') return 'Entrée'
  return stop.kind === 'present' ? String(MAINTENANT) : 'Sortie'
}

function nomComplet(stop: Stop) {
  if (stop.kind === 'piece') return `${stop.piece.year} : ${typo(stop.piece.title)}`
  if (stop.kind === 'seuil') return "L'entrée du musée"
  return stop.kind === 'present' ? `${MAINTENANT} : vous êtes ici` : 'La sortie : ce que vous rapportez'
}

// Passé (réel), présent, ou souvenir du futur : la frise leur donne une forme différente.
function genre(stop: Stop) {
  if (stop.kind !== 'piece') return stop.kind
  return stop.piece.kind
}

function aller(index: number) {
  const visit = useVisit.getState()
  // Le visiteur reprend la main : la visite guidée s'arrête.
  if (visit.visite.enCours) visit.arreterVisite()
  allerA(index)
}

export default function Frise({ className = '' }: { className?: string }) {
  const active = useVisit((s) => s.active)
  const etat = useVisit((s) => s.etat)
  const enRoute = useVisit((s) => s.enRoute)
  const wagon = useRef<HTMLSpanElement>(null)
  const compteur = useRef<HTMLParagraphElement>(null)
  const epoque = useRef<HTMLParagraphElement>(null)

  // Le repère de l'embarcation et le compteur suivent le trajet image par image, sans passer par React.
  useEffect(() => {
    let image = 0
    let vu = -1
    let annee = 0
    const suivre = () => {
      if (gallery.focus !== vu) {
        vu = gallery.focus
        if (wagon.current) wagon.current.style.left = `${(vu / (STOPS.length - 1)) * 100}%`
      }
      // L'année de la voie ; pendant la traversée de la porte, elle redescend jusqu'au présent.
      const ici = anneeDuTrajet(gallery.focus, trajet.d, trajet.franchit)
      if (ici !== annee && compteur.current) {
        annee = ici
        compteur.current.textContent = String(ici)
        compteur.current.dataset.futur = String(ici > MAINTENANT)
        // La police du compteur change avec les années : pixels, papier, futur.
        compteur.current.dataset.ere = ereTypo(ici)
        const traversee = epoqueDe(ici)
        if (epoque.current && epoque.current.textContent !== traversee.nom) {
          epoque.current.textContent = traversee.nom
          epoque.current.style.color = traversee.accent
        }
      }
      image = requestAnimationFrame(suivre)
    }
    image = requestAnimationFrame(suivre)
    return () => cancelAnimationFrame(image)
  }, [])

  return (
    <>
      <nav aria-label="Frise du temps : aller à une station" className={`frise ${className}`}>
        <span ref={wagon} aria-hidden className="frise-wagon" />
        {STOPS.map((stop, index) => (
          <button
            key={stop.key}
            type="button"
            onClick={() => aller(index)}
            aria-label={nomComplet(stop)}
            aria-current={active === index ? 'step' : undefined}
            title={nomComplet(stop)}
            data-genre={genre(stop)}
            data-etat={stop.kind === 'piece' ? etat[stop.piece.id] : undefined}
            // Deux stations de la même année : on n'écrit l'année qu'une fois sous la frise.
            data-doublon={index > 0 && etiquette(STOPS[index - 1]) === etiquette(stop) ? '' : undefined}
            className="frise-arret"
            style={{ left: `${(index / (STOPS.length - 1)) * 100}%` }}
          >
            <span className="frise-point" />
            <span className="frise-annee">{etiquette(stop)}</span>
          </button>
        ))}
      </nav>
      <p ref={compteur} aria-hidden className={`compteur ${enRoute ? 'visible' : ''}`} />
      <p ref={epoque} aria-hidden className={`epoque-traversee ${enRoute ? 'visible' : ''}`} />
    </>
  )
}
