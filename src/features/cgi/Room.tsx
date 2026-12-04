import { lazy, Suspense, useEffect, useRef } from 'react'
import { useQuality } from '../../lib/quality'
import { typo } from '../musee/data/stops'
import { useVisit } from '../musee/state'
import { Cashier, Odds } from './Desk'
import { useDoor } from './entrance'
import { cancel, escape, jump, SECTIONS, sync, useDrawer } from './floor'
import { useGame } from './store'
import { Play, Table } from './Table'
import { Simulation, Wheel } from './Wheel'
import './room.css'

// La table d'Obscura en 3D : un fichier à part, chargé à l'ouverture, aux niveaux de qualité moyen et haut.
const Casino = lazy(() => import('./scene/Casino'))

// La salle des jeux : la seule salle éclairée du musée. Obscura, l'IA obscure de l'entrée, y tient la table
// et y joue cartes sur table. Un écran de jeu : la table au centre, la main du visiteur devant lui,
// son jeu à gauche, la roulette à droite ; les cotes et la caisse s'ouvrent en tiroir.
export default function Room() {
  const open = useDoor((s) => s.open)
  const leave = useDoor((s) => s.leave)
  const chips = useGame((s) => s.chips)
  const jackpot = useGame((s) => s.jackpot)
  const paused = useQuality((s) => s.paused)
  const tier = useQuality((s) => s.tier)
  const saisie = useVisit((s) => s.saisie)
  const drawer = useDrawer((s) => s.open)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => sync(dialog.current, open), [open])
  // En qualité basse, la table est dessinée en CSS : pas de deuxième toile 3D par-dessus celle du musée.
  const scene = open && tier !== 'low'

  return (
    <>
      <dialog
        ref={dialog}
        className="cgi-salle"
        tabIndex={-1}
        aria-labelledby="cgi-titre"
        data-calme={paused || undefined}
        data-jackpot={jackpot || undefined}
        data-scene={scene || undefined}
        data-tiroir={drawer ?? undefined}
        data-lenis-prevent
        onClose={leave}
        onCancel={cancel}
        onKeyDown={escape}
      >
        <a className="cgi-evitement" href="#cgi-donne" onClick={jump('cgi-donne')}>
          Aller directement à la donne
        </a>
        {scene && (
          <Suspense fallback={null}>
            <Casino />
          </Suspense>
        )}
        <div className="cgi-ecran">
          <header className="cgi-tete">
            <nav aria-label="Dans la salle des jeux">
              <ul className="cgi-nav">
                {SECTIONS.map(([id, name]) => (
                  <li key={id}>
                    <a href={`#${id}`} onClick={jump(id)} aria-current={drawer === id ? 'true' : undefined}>
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <ul className="cgi-pastilles">
              <li className="cgi-pastille">
                <span aria-hidden className="cgi-jeton" />
                {chips} jetons
              </li>
              <li className="cgi-pastille cgi-pastille-maison">{typo('Avantage de la Maison : 0 %')}</li>
              <li>
                <button type="button" className="cgi-bouton cgi-bouton-contour" onClick={leave}>
                  Quitter la salle
                </button>
              </li>
            </ul>
          </header>

          <main className="cgi-plateau">
            <div className="cgi-titre">
              <p className="cgi-enseigne">Souvenirs du futur · Salle des jeux</p>
              <h1 id="cgi-titre">La Maison s’adapte toujours.</h1>
              <p className="cgi-chapeau">
                {typo(
                  'Au casino, la Maison gagne toujours. Dans ce musée, elle s’adapte : Obscura distribue des cartes d’accessibilité, et chaque carte gardée change toutes les salles d’un coup.',
                )}
              </p>
              <p className="cgi-requete">
                <span className="cgi-invite">obscura ›</span> {typo(`requête incomprise${saisie ? ` : « ${saisie} »` : ''}. alors j’ai regardé comment vous visitez.`)}
              </p>
            </div>
            <Table />
            <Play />
            <Wheel />
            <Odds />
            <Cashier />
          </main>

          <footer className="cgi-pied">
            <p>{typo('Aucun argent réel, aucune mise perdue. Les jetons ne s’échangent contre rien. Rien de ce qu’Obscura observe ne quitte votre navigateur.')}</p>
            <p>
              {typo('Défi CGI « All in sur l’expérience utilisateur », Nuit de l’Info 2026. CGI fête ses 50 ans avec une devise, « Bâtir l’avenir, ensemble » : ce musée s’y promène jusqu’en 2046.')}
            </p>
            <button type="button" className="cgi-bouton cgi-bouton-contour" onClick={leave}>
              Quitter la salle et retourner au musée
            </button>
          </footer>
        </div>
      </dialog>
      <Simulation />
    </>
  )
}
