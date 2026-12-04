import { useEffect, useRef, type Ref } from 'react'
import { milliers } from '../casse-site/score'
import './anomalie.css'
import { VIES } from './partie'
import { etiquette, PERIODES, type Memoire } from './periodes'
import { basculerPause, commencer, ecouterEntrees, monter, quitter, useAnomalie, type EtatAnomalie } from './session'

// ANOMALIE 2046, la seconde expérience du défi Casse-site : le jeu de Marie (PR #79), corrigé par Omar,
// repris dans le musée aux couleurs de Capgemini. Ce composant n'est que l'habillage ;
// les règles sont dans partie.ts, le dessin dans dessin.ts, la boîte de dialogue et les entrées dans session.ts.
export default function Anomalie() {
  const ouvert = useAnomalie((s) => s.ouvert)
  useEffect(() => ecouterEntrees(), [])
  return ouvert ? <Jeu /> : null
}

function Jeu() {
  const dialog = useRef<HTMLDialogElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  const etat = useAnomalie()
  useEffect(() => monter(dialog.current!, toile.current!), [])
  return <Ecran etat={etat} dialog={dialog} toile={toile} />
}

// La vue entière, à partir de l'état : c'est elle que les tests rendent.
export function Ecran({ etat, dialog, toile }: { etat: EtatAnomalie; dialog?: Ref<HTMLDialogElement>; toile?: Ref<HTMLCanvasElement> }) {
  const periode = PERIODES[etat.etape]
  return (
    <dialog
      ref={dialog}
      className="anomalie"
      aria-labelledby="anomalie-titre"
      onCancel={(e) => {
        e.preventDefault()
        quitter()
      }}
    >
      <header className="anomalie-tete">
        <div>
          <p className="anomalie-sur">Défi Casse-site · le jeu de Marie</p>
          <h2 id="anomalie-titre" className="anomalie-titre">
            Anomalie <span>2046</span>
          </h2>
        </div>
        <p className="anomalie-etape">
          <span className="anomalie-sur">
            Étape {etat.etape + 1} / {PERIODES.length}
          </span>
          <span className="anomalie-etape-annees">
            {periode.debut}–{periode.fin}
          </span>
          <span className="anomalie-etape-nom">{periode.nom}</span>
        </p>
        <dl className="anomalie-compteurs">
          <div>
            <dt>Score</dt>
            <dd>{milliers(etat.score)}</dd>
          </div>
          <div>
            <dt>Vies</dt>
            <dd>
              <span aria-hidden>
                {'●'.repeat(etat.vies)}
                {'○'.repeat(Math.max(0, VIES - etat.vies))}
              </span>
              <span className="sr-only">{etat.vies}</span>
            </dd>
          </div>
          <div>
            <dt>Temps</dt>
            <dd>{etat.temps}&nbsp;s</dd>
          </div>
          <div>
            <dt>Rappel</dt>
            <dd data-pret={etat.charge >= 6 || undefined}>{etat.charge}/6</dd>
          </div>
        </dl>
      </header>
      <div className="anomalie-scene">
        <canvas
          ref={toile}
          className="anomalie-toile"
          role="img"
          aria-label="Le rail du temps : les cartels du musée, recouverts par l'anomalie. Chaque brique cassée rend leurs mots lisibles."
        />
        {etat.ecran === 'accueil' && <Accueil />}
        {etat.ecran === 'jeu' && etat.pause && <Pause />}
        {etat.ecran === 'fin' && <Fin etat={etat} />}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {etat.annonce}
      </p>
      <footer className="anomalie-pied">
        <p className="anomalie-aide" aria-hidden>
          Flèches, souris ou doigt · Espace&nbsp;: lancer · P&nbsp;: pause · R&nbsp;: rappel · Échap&nbsp;: quitter
        </p>
        <div className="anomalie-actions">
          {etat.ecran === 'jeu' && (
            <button type="button" className="anomalie-bouton anomalie-bouton-clair" onClick={basculerPause}>
              {etat.pause ? 'Reprendre' : 'Pause'}
            </button>
          )}
          <button type="button" className="anomalie-bouton anomalie-bouton-clair" onClick={quitter}>
            Quitter
          </button>
        </div>
      </footer>
    </dialog>
  )
}

export function Accueil() {
  return (
    <section className="anomalie-carte" aria-labelledby="anomalie-accueil">
      <p className="anomalie-sur">2046 · Alerte</p>
      <h3 id="anomalie-accueil" className="anomalie-carte-titre">
        Une anomalie corrompt les archives du musée.
      </h3>
      <p>
        Quarante ans de découvertes deviennent illisibles. Guidez la sphère sur le rail du temps, de 2006 à 2046, et cassez la corruption&nbsp;:
        chaque brique brisée rend ses mots à un cartel.
      </p>
      <ul className="anomalie-regles">
        <li>Un souvenir est libéré aux quatre cinquièmes&nbsp;: la fin de son texte se répare seule.</li>
        <li>Une capsule toutes les quatre briques&nbsp;: multiballe, plateforme élargie, ralenti, sphère qui traverse.</li>
        <li>Six fragments chargent le rappel (R)&nbsp;: les sphères reviennent sur le dispositif.</li>
      </ul>
      <button type="button" className="anomalie-bouton" onClick={commencer}>
        Lancer le rail
      </button>
      <p className="anomalie-credit">Un jeu de Marie, corrigé par Omar, de l'équipe 1 of 1's, repris aux couleurs de Capgemini.</p>
    </section>
  )
}

export function Pause() {
  return (
    <section className="anomalie-carte" aria-labelledby="anomalie-pause">
      <h3 id="anomalie-pause" className="anomalie-carte-titre">
        Pause
      </h3>
      <p>Le rail est immobile. Reprenez avec P ou le bouton.</p>
      <div className="anomalie-actions">
        <button type="button" className="anomalie-bouton" onClick={basculerPause}>
          Reprendre
        </button>
        <button type="button" className="anomalie-bouton anomalie-bouton-clair" onClick={commencer}>
          Recommencer
        </button>
      </div>
    </section>
  )
}

export function Fin({ etat }: { etat: EtatAnomalie }) {
  const gagne = etat.phase === 'gagne'
  const total = etat.liberes.length + etat.manques.length
  return (
    <section className="anomalie-carte anomalie-fin" aria-labelledby="anomalie-fin">
      <p className="anomalie-sur">{gagne ? 'Terminus 2046' : 'Signal perdu'}</p>
      <h3 id="anomalie-fin" className="anomalie-carte-titre">
        {gagne ? 'La mémoire est restaurée.' : 'L’anomalie l’emporte, cette fois.'}
      </h3>
      <dl className="anomalie-bilan">
        <div>
          <dt>Score</dt>
          <dd>{milliers(etat.score)}</dd>
        </div>
        <div>
          <dt>Souvenirs libérés</dt>
          <dd>
            {etat.liberes.length} / {total}
          </dd>
        </div>
        <div>
          <dt>Plus longue série</dt>
          <dd>{etat.serieMax}</dd>
        </div>
      </dl>
      {etat.liberes.length > 0 && (
        <>
          <h4 className="anomalie-sur">Archives retrouvées</h4>
          <ul className="anomalie-archives">
            {etat.liberes.map((m) => (
              <Archive key={m.id} m={m} />
            ))}
          </ul>
        </>
      )}
      {etat.manques.length > 0 && (
        <>
          <h4 className="anomalie-sur">Restées corrompues</h4>
          <ul className="anomalie-manques">
            {etat.manques.map((m) => (
              <li key={m.id}>
                {etiquette(m)} · {m.titre}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="anomalie-actions">
        <button type="button" className="anomalie-bouton" onClick={commencer}>
          Rejouer
        </button>
        <button type="button" className="anomalie-bouton anomalie-bouton-clair" onClick={quitter}>
          Revenir au musée
        </button>
      </div>
    </section>
  )
}

function Archive({ m }: { m: Memoire }) {
  return (
    <li>
      <span className="anomalie-archive-etiquette" data-reel={m.reel}>
        {etiquette(m)}
      </span>{' '}
      {m.titre}{' '}
      <a href={m.source.url} target="_blank" rel="noreferrer noopener">
        Source&nbsp;: {m.source.label}
      </a>
    </li>
  )
}
