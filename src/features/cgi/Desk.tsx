import { typo } from '../musee/data/stops'
import { useVisit } from '../musee/state'
import { FAMILIES, cardById } from './cards'
import { BASE, LEARNING_RATE, probabilities, REASONS, scoreCards, TEMPERATURE } from './croupier'
import { closeDrawer, french, percent, share, signed, useDesk, useDrawer, type Drawer } from './floor'
import { readSignals, type SignalName } from './signals'
import { useGame } from './store'
import { bars, encodeTicket } from './ticket'

// Un tiroir de la salle : fermé, il est hors de portée du clavier et des lecteurs d'écran (inert) ;
// ouvert, il glisse par-dessus la table et se referme par son bouton ou par Échap.
function useOpen(id: Drawer) {
  return useDrawer((s) => s.open === id)
}

function Close({ name }: { name: string }) {
  return (
    <button type="button" className="cgi-bouton cgi-bouton-contour cgi-fermer" aria-label={`Fermer ${name}`} onClick={() => closeDrawer()}>
      Fermer
    </button>
  )
}

// Cartes sur table : tout ce qu'Obscura a observé, ce qu'elle a appris, et la cote de chaque carte.
// C'est la seule salle du musée où l'IA « obscure » montre son jeu.
export function Odds() {
  const prefs = useGame((s) => s.prefs)
  const active = useGame((s) => s.active)
  const reset = useGame((s) => s.reset)
  // La main change à chaque donne : les cotes sont relues à ce moment-là.
  useGame((s) => s.hand)
  const signals = readSignals()
  const scored = scoreCards(signals, prefs)
  const odds = new Map(probabilities(scored.filter((s) => !active.includes(s.card.id))).map((o) => [o.id, o.p]))
  const rows = [...scored].sort((a, b) => (odds.get(b.card.id) ?? -1) - (odds.get(a.card.id) ?? -1))
  const seen = (Object.keys(REASONS) as SignalName[]).filter((name) => signals[name] > 0)
  const open = useOpen('cgi-table')

  return (
    <section id="cgi-table" aria-labelledby="cgi-table-titre" className="cgi-bande cgi-tiroir" inert={!open} data-ouvert={open || undefined}>
      <div className="cgi-colonne">
        <div className="cgi-tiroir-tete">
          <h2 id="cgi-table-titre" tabIndex={-1}>
            Cartes sur table
          </h2>
          <Close name="Cartes sur table" />
        </div>
        <p className="cgi-texte">
          {typo(
            'Obscura est une IA obscure : à l’entrée du musée, elle n’a rien expliqué. Ici, elle montre son jeu. Elle tourne tout entière dans votre navigateur : aucun serveur, aucune clé, rien n’est envoyé.',
          )}
        </p>
        <div className="cgi-deux">
          <div>
            <h3>Ce qu’elle a observé</h3>
            {seen.length > 0 ? (
              <table className="cgi-tableau">
                <caption className="sr-only">Les gestes comptés par Obscura pendant votre visite</caption>
                <thead>
                  <tr>
                    <th scope="col">Geste</th>
                    <th scope="col">Compte</th>
                  </tr>
                </thead>
                <tbody>
                  {seen.map((name) => (
                    <tr key={name}>
                      <th scope="row">{typo(REASONS[name].label)}</th>
                      <td>{name === 'reducedMotion' || name === 'moreContrast' ? 'oui' : french(signals[name])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="cgi-texte">{typo('Rien pour l’instant. Visitez quelques salles, puis revenez : elle aura des indices.')}</p>
            )}
            <p className="cgi-note">{typo('Des comptes, jamais un contenu : ni ce que vous lisez, ni l’endroit où vous cliquez.')}</p>

            <h3>Comment elle décide</h3>
            <ol className="cgi-etapes">
              <li>{typo(`Chaque carte part de ${french(BASE)}. Chaque geste observé ajoute son poids, de moins en moins à mesure qu’il se répète.`)}</li>
              <li>{typo(`Garder une carte lui ajoute ${french(LEARNING_RATE)} ; se coucher lui retire ${french(LEARNING_RATE)} ; la retirer du jeu, ${french(LEARNING_RATE / 2)}.`)}</li>
              <li>{typo(`Les scores deviennent des cotes (un softmax, température ${french(TEMPERATURE)}), et la donne est tirée sans remise.`)}</li>
              <li>{typo('Une carte sans aucun indice, glissée parmi des cartes qui en ont : c’est son bluff, et sa façon d’explorer.')}</li>
            </ol>
            <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={reset}>
              Tout oublier de moi
            </button>
          </div>

          <div>
            <h3>Les cotes</h3>
            <table className="cgi-tableau cgi-cotes">
              <caption>{typo('La cote d’une carte : la probabilité qu’Obscura la tire en premier du sabot.')}</caption>
              <thead>
                <tr>
                  <th scope="col">Carte</th>
                  <th scope="col">Indice</th>
                  <th scope="col">Appris</th>
                  <th scope="col">Cote</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ card, reason }) => {
                  const p = odds.get(card.id)
                  return (
                    <tr key={card.id}>
                      <th scope="row">
                        <span aria-hidden className="cgi-cotes-couleur" data-famille={card.family}>
                          {FAMILIES[card.family].suit}
                        </span>{' '}
                        {card.name}
                      </th>
                      <td>{reason ? REASONS[reason].label : 'aucun'}</td>
                      <td>{signed(prefs[card.id] ?? 0)}</td>
                      <td>
                        {p === undefined ? (
                          'en jeu'
                        ) : (
                          <>
                            {percent(p)}
                            <span aria-hidden className="cgi-jauge">
                              <span style={{ width: share(p) }} />
                            </span>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}

// La caisse : on repart avec ses gains. Ici, les gains sont des réglages, et ils tiennent dans un ticket.
export function Cashier() {
  const active = useGame((s) => s.active)
  const chips = useGame((s) => s.chips)
  const ledger = useGame((s) => s.ledger)
  const billet = useVisit((s) => s.billet)
  const { code, notice, copied, type, submit, copy } = useDesk()
  const ticket = encodeTicket(active)
  const open = useOpen('cgi-caisse')

  return (
    <section id="cgi-caisse" aria-labelledby="cgi-caisse-titre" className="cgi-bande cgi-tiroir" inert={!open} data-ouvert={open || undefined}>
      <div className="cgi-colonne">
        <div className="cgi-tiroir-tete">
          <h2 id="cgi-caisse-titre" tabIndex={-1}>
            La caisse
          </h2>
          <Close name="La caisse" />
        </div>
        <p className="cgi-texte">
          {typo('Au casino, on repart avec un ticket à encaisser. Le vôtre contient vos cartes : ouvrez son lien sur un autre appareil, et le musée s’y règle tout seul. Sans compte, sans serveur : tout tient dans le code.')}
        </p>
        <div className="cgi-deux">
          <div className="cgi-ticket">
            <p className="cgi-ticket-tete">Souvenirs du futur · Salle des jeux</p>
            <h3>Ticket de caisse</h3>
            <dl>
              <div>
                <dt>Billet d’entrée</dt>
                <dd>{billet ?? 'non présenté'}</dd>
              </div>
              <div>
                <dt>Cartes en jeu</dt>
                <dd>{active.length ? active.map((id) => cardById(id).name).join(', ') : 'aucune'}</dd>
              </div>
              <div>
                <dt>Jetons</dt>
                <dd>{chips}</dd>
              </div>
              <div>
                <dt>Valeur en euros</dt>
                <dd>0,00 €</dd>
              </div>
            </dl>
            <p className="cgi-ticket-code">
              <span className="sr-only">{typo('Code du ticket : ')}</span>
              {ticket}
            </p>
            <div aria-hidden className="cgi-barres">
              {bars(ticket).map((width, i) => (
                <span key={`${i}-${width}`} style={{ width: width * 2 }} />
              ))}
            </div>
            <button type="button" className="cgi-bouton" onClick={() => void copy(active)}>
              Copier le lien de ce ticket
            </button>
            <p role="status" className="cgi-avis" data-erreur={copied?.error || undefined}>
              {copied && typo((copied.error ? 'Erreur : ' : '') + copied.text)}
            </p>
          </div>

          <div>
            <form
              className="cgi-guichet"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                submit()
              }}
            >
              <h3>{typo('Vous avez un ticket ?')}</h3>
              <label htmlFor="cgi-code">Code du ticket</label>
              <p id="cgi-code-aide" className="cgi-note">
                {typo('Exemple : 2046-1F-7. Votre billet d’entrée du musée est accepté aussi.')}
              </p>
              <input
                id="cgi-code"
                name="code"
                type="text"
                value={code}
                onChange={(event) => type(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={notice?.error || undefined}
                aria-describedby="cgi-code-aide cgi-code-avis"
              />
              {/* L'erreur est écrite en toutes lettres, annoncée, et reliée au champ : jamais une simple couleur. */}
              <p id="cgi-code-avis" role="alert" className="cgi-avis" data-erreur={notice?.error || undefined}>
                {notice && typo((notice.error ? 'Erreur : ' : '') + notice.text)}
              </p>
              <button type="submit" className="cgi-bouton">
                Encaisser ce ticket
              </button>
            </form>

            <h3>Relevé de jetons</h3>
            <p className="cgi-note">{typo('Les jetons récompensent ce que vous découvrez. Ils ne s’échangent contre rien et ne débloquent rien : toutes les cartes sont offertes.')}</p>
            {ledger.length > 0 ? (
              <ul className="cgi-releve">
                {ledger.map((entry, i) => (
                  <li key={`${i}-${entry.why}`}>
                    <b>+{entry.n}</b> {typo(entry.why)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cgi-texte">Aucun gain pendant cette visite, pour l’instant.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
