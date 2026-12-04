import { useEffect, useRef } from 'react'
import { useQuality } from '../../lib/quality'
import { typo } from '../musee/data/stops'
import { useVisit } from '../musee/state'
import { Cashier, Odds } from './Desk'
import { useDoor } from './entrance'
import { jump, SECTIONS, sync } from './floor'
import { useGame } from './store'
import { Play, Table } from './Table'
import { Simulation, Wheel } from './Wheel'
import './room.css'

// La salle des jeux : la seule salle éclairée du musée. Obscura, l'IA obscure de l'entrée, y tient la table
// et y joue cartes sur table. Aux couleurs de CGI, qui propose ce défi : violet, rouge, lavande, beaucoup de blanc.
export default function Room() {
  const open = useDoor((s) => s.open)
  const leave = useDoor((s) => s.leave)
  const chips = useGame((s) => s.chips)
  const jackpot = useGame((s) => s.jackpot)
  const paused = useQuality((s) => s.paused)
  const saisie = useVisit((s) => s.saisie)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => sync(dialog.current, open), [open])

  return (
    <>
      <dialog
        ref={dialog}
        className="cgi-salle"
        aria-labelledby="cgi-titre"
        data-calme={paused || undefined}
        data-jackpot={jackpot || undefined}
        data-lenis-prevent
        onClose={leave}
      >
        <a className="cgi-evitement" href="#cgi-donne" onClick={jump('cgi-donne')}>
          Aller directement à la donne
        </a>
        <header className="cgi-tete">
          <div className="cgi-colonne">
            <div className="cgi-tete-ligne">
              <p className="cgi-enseigne">Souvenirs du futur · Salle des jeux</p>
              <ul className="cgi-pastilles">
                <li className="cgi-pastille">
                  <span aria-hidden className="cgi-jeton" />
                  {chips} jetons
                </li>
                <li className="cgi-pastille">{typo('Avantage de la Maison : 0 %')}</li>
                <li>
                  <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={leave}>
                    Quitter la salle
                  </button>
                </li>
              </ul>
            </div>
            <h1 id="cgi-titre" tabIndex={-1}>
              La Maison s’adapte toujours.
            </h1>
            <p className="cgi-chapeau">
              {typo(
                'Au casino, la Maison gagne toujours. Dans ce musée, elle s’adapte : Obscura distribue des cartes d’accessibilité, et chaque carte gardée change toutes les salles d’un coup.',
              )}
            </p>
            <p className="cgi-requete">
              <span className="cgi-invite">obscura ›</span> {typo(`requête incomprise${saisie ? ` : « ${saisie} »` : ''}. alors j’ai regardé comment vous visitez.`)}
            </p>
            <nav aria-label="Dans la salle des jeux">
              <ul className="cgi-nav">
                {SECTIONS.map(([id, name]) => (
                  <li key={id}>
                    <a href={`#${id}`} onClick={jump(id)}>
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>

        <main>
          <Table />
          <Play />
          <Wheel />
          <Odds />
          <Cashier />
        </main>

        <footer className="cgi-pied">
          <div className="cgi-colonne">
            <p>{typo('Aucun argent réel, aucune mise perdue. Les jetons ne s’échangent contre rien. Rien de ce qu’Obscura observe ne quitte votre navigateur.')}</p>
            <p>
              {typo('Défi CGI « All in sur l’expérience utilisateur », Nuit de l’Info 2026. CGI fête ses 50 ans avec une devise, « Bâtir l’avenir, ensemble » : ce musée s’y promène jusqu’en 2046.')}
            </p>
            <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={leave}>
              Quitter la salle et retourner au musée
            </button>
          </div>
        </footer>
      </dialog>
      <Simulation />
    </>
  )
}
