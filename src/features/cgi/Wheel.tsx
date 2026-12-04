import { useQuality } from '../../lib/quality'
import { typo } from '../musee/data/stops'
import { cardById, fullName } from './cards'
import { angleOf, CONDITIONS, labelOf, PIPS, POCKETS, SECONDS, useWheel, wedge } from './roulette'
import { useGame } from './store'

// Le dé de l'empathie : une face par regard.
function Die({ face }: { face: number }) {
  return (
    <svg aria-hidden viewBox="0 0 30 30" className="cgi-de">
      <rect x="1" y="1" width="28" height="28" rx="4" />
      {PIPS[face].map(([column, row]) => (
        <circle key={`${column}-${row}`} cx={8 + column * 7} cy={8 + row * 7} r="2.4" />
      ))}
    </svg>
  )
}

// La roue : une case par pièce du musée, de 2007 à 2046. La première Nuit de l'Info tient lieu de zéro.
function Disc({ turn, calm }: { turn: number; calm: boolean }) {
  return (
    <svg aria-hidden viewBox="-112 -112 224 224" className="cgi-roue">
      <circle r="108" className="cgi-roue-bord" />
      <g className="cgi-roue-disque" data-calme={calm || undefined} style={{ transform: `rotate(${angleOf(turn)}deg)` }}>
        {POCKETS.map((pocket, i) => {
          const label = labelOf(i, 82)
          return (
            <g key={pocket.index}>
              <path d={wedge(i, 62, 102)} className="cgi-case" data-case={i === 0 ? 'zero' : i % 2 ? 'rouge' : 'violet'} />
              <text x={label.x} y={label.y} transform={`rotate(${label.degrees} ${label.x} ${label.y})`} className="cgi-case-annee">
                {String(pocket.year).slice(2)}
              </text>
            </g>
          )
        })}
        {/* Au centre, le sténopé d'Obscura : elle regarde. */}
        <circle r="60" className="cgi-roue-coeur" />
        <circle r="22" className="cgi-roue-iris" />
        <circle r="6" className="cgi-roue-pupille" />
      </g>
      <path d="M0 -99l-7 -12h14z" className="cgi-repere" />
      <circle cy="-92" r="5" className="cgi-bille" />
    </svg>
  )
}

export function Wheel() {
  const { stage, turn, pocket, condition, answer, launch, live, reply } = useWheel()
  const paused = useQuality((s) => s.paused)
  const active = useGame((s) => s.active)
  const keep = useGame((s) => s.keep)
  const drawn = POCKETS[pocket]
  const look = CONDITIONS[condition]
  const settled = stage !== 'idle' && stage !== 'spinning'
  const right = answer !== null && look.answers.includes(answer)

  return (
    <section id="cgi-roulette" aria-labelledby="cgi-roulette-titre" className="cgi-bande cgi-bande-nuit">
      <div className="cgi-colonne cgi-roulette">
        <Disc turn={turn} calm={paused} />
        <div>
          <h2 id="cgi-roulette-titre" tabIndex={-1}>
            La roulette de l’empathie
          </h2>
          <p className="cgi-texte">
            {typo(
              `La roue choisit une pièce du musée, le dé choisit un regard. Vous irez voir cette pièce pendant ${SECONDS} secondes avec les yeux d’un autre visiteur : vous pourrez arrêter à tout moment.`,
            )}
          </p>

          {stage === 'spinning' && <p className="cgi-tirage-attente">Rien ne va plus…</p>}

          {settled && (
            <dl className="cgi-tirage">
              <div>
                <dt>La bille</dt>
                <dd>
                  <b className="cgi-tirage-annee">{drawn.year}</b> {typo(drawn.title)}
                </dd>
              </div>
              <div>
                <dt>Le dé</dt>
                <dd>
                  <Die face={condition} /> <b>{look.name}</b>
                  <span className="cgi-tirage-vecu">{typo(look.lived)}</span>
                </dd>
              </div>
            </dl>
          )}

          {stage === 'question' && (
            // Au retour du musée, la salle se rouvre ici : la question prend le focus et annonce sa légende.
            <fieldset className="cgi-question" tabIndex={-1}>
              <legend>{typo('Quelle carte aurait aidé ce visiteur ?')}</legend>
              <ul>
                {look.choices.map((id) => (
                  <li key={id}>
                    <button type="button" className="cgi-bouton cgi-bouton-blanc" onClick={() => reply(id)}>
                      {fullName(cardById(id))}
                    </button>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          {stage === 'answered' && answer && (
            <div className="cgi-reponse">
              {/* Le résultat est écrit, pas seulement coloré. */}
              <p className="cgi-reponse-verdict" data-juste={right || undefined}>
                <span aria-hidden>{right ? '✓' : '✕'}</span> {typo(`${right ? 'Bonne réponse' : 'Pas cette fois'} : ${cardById(answer).name}.`)}
              </p>
              <p>{typo(look.why)}</p>
              <ul className="cgi-rail">
                {look.answers
                  .filter((id) => !active.includes(id))
                  .map((id) => (
                    <li key={id}>
                      <button type="button" className="cgi-bouton cgi-bouton-blanc" onClick={() => keep(id)}>
                        Garder « {cardById(id).name} » pour ma visite
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <div className="cgi-rail">
            {stage === 'landed' && (
              <button type="button" className="cgi-bouton cgi-bouton-blanc" onClick={live}>
                {typo(`Y aller : ${SECONDS} secondes avec ce regard`)}
              </button>
            )}
            {stage !== 'spinning' && stage !== 'question' && (
              <button type="button" className={`cgi-bouton ${stage === 'idle' ? 'cgi-bouton-blanc' : 'cgi-bouton-contour'}`} onClick={() => launch()}>
                {stage === 'idle' ? 'Lancer la roulette' : 'Relancer la roulette'}
              </button>
            )}
          </div>

          <p className="cgi-source">
            {typo('Au moins 2,2 milliards de personnes dans le monde vivent avec une déficience visuelle. Source : ')}
            <a href="https://www.who.int/publications/i/item/9789241516570" target="_blank" rel="noreferrer noopener">
              Organisation mondiale de la santé, Rapport mondial sur la vision, 2019 (nouvel onglet)
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  )
}

// Pendant les vingt secondes : un voile sur tout le musée, et un bandeau net, au clavier, pour arrêter.
export function Simulation() {
  const stage = useWheel((s) => s.stage)
  const left = useWheel((s) => s.left)
  const pocket = useWheel((s) => s.pocket)
  const condition = useWheel((s) => s.condition)
  const stop = useWheel((s) => s.stop)
  if (stage !== 'living') return null
  const drawn = POCKETS[pocket]

  return (
    <>
      <div aria-hidden className="cgi-voile" data-regard={CONDITIONS[condition].id} />
      <div role="region" aria-label="Roulette de l’empathie en cours" className="cgi-bandeau">
        <p id="cgi-bandeau-texte">
          <b>{CONDITIONS[condition].name}</b> · {drawn.year}, {typo(drawn.title)}. Essayez de lire le cartel.
        </p>
        <p role="timer" aria-live="off" className="cgi-bandeau-temps">
          {left} s
        </p>
        <button type="button" autoFocus className="cgi-bouton" aria-describedby="cgi-bandeau-texte" onClick={stop}>
          Arrêter et revenir à la salle
        </button>
      </div>
    </>
  )
}
