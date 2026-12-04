import { useQuality } from '../../../lib/quality'
import { SOUVENIRS } from '../data/stops'
import { allerA } from '../trajet'
import { useVisit } from '../state'
import Frise from './Frise'

// La barre du haut : toujours là, toujours au clavier. Le bouton Pause arrête les animations ET le temps.
export default function Barre() {
  const paused = useQuality((s) => s.paused)
  const togglePaused = useQuality((s) => s.togglePaused)
  const futurOuvert = useVisit((s) => s.futurOuvert)
  const guidee = useVisit((s) => s.visite.enCours)
  const arreterVisite = useVisit((s) => s.arreterVisite)
  const setPlan = useVisit((s) => s.setPlan)
  const son = useVisit((s) => s.son)
  const toggleSon = useVisit((s) => s.toggleSon)

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-4 wide:px-14 wide:py-6 print:hidden">
      <a
        href="#seuil"
        onClick={(event) => {
          event.preventDefault()
          allerA(0)
        }}
        className={`etiquette pointer-events-auto py-2 text-paper/80 hover:text-paper ${futurOuvert ? 'max-[440px]:hidden' : ''}`}
      >
        {/* Le nom suit le parcours : « Souvenirs » en pixels d'hier, « du futur » dans la police de demain. */}
        <span className="logo-passe">Souvenirs</span> <span className="logo-futur max-[420px]:hidden">du futur</span>
      </a>
      {/* Sur téléphone, la frise passe sous la barre, sur toute la largeur. */}
      <Frise className="pointer-events-auto order-last basis-full wide:order-none wide:mx-8 wide:basis-0 wide:grow" />
      <div className="pointer-events-auto ml-auto flex items-center gap-2">
        {futurOuvert && <Memoire />}
        {guidee && (
          <button type="button" onClick={arreterVisite} className="bouton-barre border-signal! text-signal">
            Arrêter la visite
          </button>
        )}
        {/* Sur téléphone, ce réglage est dans le plan : la barre n'a pas la place. */}
        <button
          type="button"
          onClick={toggleSon}
          aria-pressed={son}
          aria-label={son ? 'Couper le son' : 'Remettre le son'}
          className="bouton-barre hidden wide:inline-flex wide:items-center"
        >
          {son ? 'Son' : 'Muet'}
        </button>
        <button type="button" onClick={() => setPlan(true)} className="bouton-barre">
          Plan
        </button>
        <button
          type="button"
          onClick={togglePaused}
          aria-pressed={paused}
          aria-label={paused ? 'Reprendre les animations et le temps' : 'Mettre en pause les animations et le temps'}
          className="bouton-barre"
        >
          {paused ? 'Reprendre' : 'Pause'}
        </button>
      </div>
    </header>
  )
}

// La mémoire en un coup d'œil : une barre par souvenir du futur, qui se vide à mesure qu'il s'efface.
function Memoire() {
  const nettete = useVisit((s) => s.nettete)
  const etat = useVisit((s) => s.etat)
  const ancres = SOUVENIRS.filter((p) => etat[p.id] === 'ancre').length
  const effaces = SOUVENIRS.filter((p) => etat[p.id] === 'efface').length

  return (
    <div
      role="img"
      aria-label={`Souvenirs du futur : ${ancres} ancrés sur ${SOUVENIRS.length}, ${effaces} effacés`}
      className="flex h-10 items-center gap-2.5 rounded-full border border-paper/20 bg-ink/65 px-3.5"
    >
      <div className="flex items-end gap-1">
        {SOUVENIRS.map((piece) => (
          <span key={piece.id} className="relative block h-4 w-1 overflow-hidden rounded-full bg-paper/15">
            <span
              className={`absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-200 ease-linear ${etat[piece.id] === 'ancre' ? 'bg-signal' : 'bg-paper'}`}
              style={{ height: `${Math.round(nettete[piece.id] * 100)}%` }}
            />
          </span>
        ))}
      </div>
      <span className="etiquette tabular-nums">
        {ancres}/{SOUVENIRS.length}
      </span>
    </div>
  )
}
