import { lazy, Suspense, useEffect } from 'react'
import { useVisit } from '../musee/state'
import { useDoor, watch } from './entrance'
import './door.css'

// Défi CGI, « All in sur l'expérience utilisateur » : la salle des jeux du musée, où la Maison s'adapte toujours.
// Seule la porte est chargée avec le musée. La salle (cartes, croupière, roulette, caisse) est un fichier à part,
// demandé à la première entrée : tant qu'on n'entre pas, elle ne coûte rien.
const Room = lazy(() => import('./Room'))

export default function Door() {
  const entered = useDoor((s) => s.entered)
  const sign = useDoor((s) => s.sign)
  const busy = useDoor((s) => s.busy)
  const enter = useDoor((s) => s.enter)
  // La porte apparaît quand le visiteur a quitté l'entrée du musée, ou dès qu'Obscura a quelque chose à lui dire.
  const inside = useVisit((s) => s.active > 0)
  useEffect(() => watch(), [])

  return (
    <div className="cgi">
      {(inside || sign) && !busy && (
        <button type="button" className="cgi-porte" data-signe={sign || undefined} onClick={enter}>
          <span aria-hidden className="cgi-porte-jeton" />
          <span className="cgi-porte-nom">Salle des jeux</span>
          {sign && <span className="cgi-porte-signe">Obscura a une carte pour vous</span>}
        </button>
      )}
      <p aria-live="polite" className="sr-only">
        {sign ? 'Obscura a remarqué quelque chose dans votre visite : la salle des jeux a une carte pour vous.' : ''}
      </p>
      {entered && (
        <Suspense fallback={null}>
          <Room />
        </Suspense>
      )}
    </div>
  )
}
