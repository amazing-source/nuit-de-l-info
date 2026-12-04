import { useEffect, useRef } from 'react'
import './casse-site.css'
import { milliers } from './score'
import { annuler, basculerPause, demander, ecouterEntrees, monter, quitter, rejouer, surFermeture, surveiller, useCasse, type Resultat } from './session'

// Le défi « Casse-site » : un casse-briques dont les briques sont la page du musée que l'on regarde.
// Ce composant ne porte que l'habillage (le bouton d'entrée, le score, l'écran de fin) ;
// tout le jeu est dans session.ts, partie.ts et dessin.ts.
export default function CasseSite() {
  const pret = useCasse((s) => s.pret)
  const ouvert = useCasse((s) => s.ouvert)
  useEffect(() => surveiller(), [])
  useEffect(() => ecouterEntrees(), [])

  if (ouvert) return <Jeu />
  if (!pret) return null
  return (
    <button type="button" onClick={demander} className="casse-entree" title="Casser cette page (touche B)">
      <span aria-hidden className="casse-entree-balle" />
      <span className="casse-entree-nom">Casser cette page</span>
    </button>
  )
}

const TITRES = { silence: true, reconstruction: true } as const

export function Jeu() {
  const dialog = useRef<HTMLDialogElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  useEffect(() => monter(dialog.current, toile.current), [])
  const etape = useCasse((s) => s.etape)
  const service = useCasse((s) => s.service)
  const pause = useCasse((s) => s.pause)
  const conseil = useCasse((s) => s.conseil)
  const message = useCasse((s) => s.message)
  const resultat = useCasse((s) => s.resultat)

  return (
    <dialog ref={dialog} className="casse" aria-label="Casse-site : la page devient les briques" onCancel={annuler} onClose={surFermeture}>
      <canvas ref={toile} tabIndex={-1} className="casse-toile" aria-label="Terrain de jeu : la page du musée, en briques" />

      <div className="casse-centre" aria-hidden>
        {etape === 'jeu' && pause && <p className="casse-titre">Pause</p>}
        {etape === 'jeu' && !pause && service && (
          <>
            <p className="casse-etiquette casse-lancer">Espace, clic ou toucher&nbsp;: lancer la balle</p>
            <p className="casse-conseil">{conseil}</p>
          </>
        )}
        {etape in TITRES && resultat && (
          <p className="casse-titre">{etape === 'silence' ? (resultat.gagne ? 'Tout est oublié.' : 'La mémoire a tenu.') : 'Le musée se souvient.'}</p>
        )}
      </div>

      {etape === 'fin' && resultat ? <Fin resultat={resultat} /> : <Bandeau />}
      <p aria-live="polite" className="casse-annonce">
        {message}
      </p>
    </dialog>
  )
}

// Le bandeau du bas : la netteté de la page (comme celle d'un souvenir), le score, les balles, et de quoi sortir.
function Bandeau() {
  const score = useCasse((s) => s.score)
  const serie = useCasse((s) => s.serie)
  const vies = useCasse((s) => s.vies)
  const pause = useCasse((s) => s.pause)
  const message = useCasse((s) => s.message)
  const pourcent = Math.round(useCasse((s) => s.nettete) * 100)

  return (
    <div className="casse-bandeau">
      <div className="casse-jauge">
        <span className="casse-etiquette">
          Netteté <span className="casse-chiffre">{pourcent}&nbsp;%</span>
        </span>
        <div role="meter" aria-label="Netteté de la page" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent} className="casse-jauge-fond">
          <div className="casse-jauge-niveau" style={{ width: `${pourcent}%` }} />
        </div>
      </div>
      <p className="casse-etiquette casse-score">
        <span className="casse-chiffre">{milliers(score)}</span>
        <span className="casse-large"> pts</span>
        {serie > 1 && <span className="casse-serie casse-large"> · série {serie}</span>}
      </p>
      <p className="casse-etiquette casse-message">{message || 'Flèches ou souris · P pause · Échap quitter'}</p>
      <p className="casse-vies" role="img" aria-label={`${vies} balle${vies > 1 ? 's' : ''} en réserve`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={i < vies ? 'casse-vie' : 'casse-vie casse-vie-perdue'} />
        ))}
      </p>
      <button type="button" onClick={basculerPause} aria-pressed={pause} className="casse-bouton">
        {pause ? 'Reprendre' : 'Pause'}
      </button>
      <button type="button" onClick={quitter} aria-label="Quitter le casse-site" className="casse-bouton">
        <span className="casse-large">Quitter</span>
        <span aria-hidden className="casse-etroit">
          ✕
        </span>
      </button>
    </div>
  )
}

function Fin({ resultat }: { resultat: Resultat }) {
  return (
    <div className="casse-fin">
      <p className="casse-etiquette casse-signal">
        Casse-site · {resultat.gagne ? 'page oubliée' : 'partie terminée'}
        {resultat.nouveau && ' · nouveau record'}
      </p>
      <h2 className="casse-mention">{resultat.mention}</h2>
      <p className="casse-recit">
        {resultat.gagne
          ? `Vous avez fait oublier toute la page en ${resultat.secondes}\u00a0s.`
          : `Il restait ${Math.round(resultat.reste * 100)}\u00a0% de la page quand la dernière balle est tombée.`}{' '}
        Le musée, lui, se souvient de tout&nbsp;: la page est revenue à sa place.
      </p>
      <dl className="casse-bilan">
        <div>
          <dt className="casse-etiquette">Score</dt>
          <dd>{milliers(resultat.score)}</dd>
        </div>
        <div>
          <dt className="casse-etiquette">Plus longue série</dt>
          <dd>{resultat.serieMax}</dd>
        </div>
        <div>
          <dt className="casse-etiquette">Temps</dt>
          <dd>{resultat.secondes}&nbsp;s</dd>
        </div>
        <div>
          <dt className="casse-etiquette">Record</dt>
          <dd>{milliers(resultat.record)}</dd>
        </div>
      </dl>
      <div className="casse-choix">
        <button type="button" onClick={rejouer} className="casse-bouton casse-bouton-plein" autoFocus>
          Rejouer
        </button>
        <button type="button" onClick={quitter} className="casse-bouton">
          Revenir au musée
        </button>
      </div>
    </div>
  )
}
