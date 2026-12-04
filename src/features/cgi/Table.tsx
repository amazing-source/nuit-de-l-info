import type { CSSProperties } from 'react'
import { typo } from '../musee/data/stops'
import CardFace from './CardFace'
import { cardById } from './cards'
import { evaluateHand, explain } from './croupier'
import { percent, share } from './floor'
import { readSignals } from './signals'
import { useGame } from './store'

// La donne : Obscura pose trois cartes, face visible. On garde, on se couche, on fait tapis,
// ou on la démasque : une des cartes peut être un bluff, proposée sans le moindre indice.
export function Table() {
  const hand = useGame((s) => s.hand)
  const shown = useGame((s) => s.shown)
  const called = useGame((s) => s.called)
  const line = useGame((s) => s.line)
  const { deal, keep, fold, allIn, call, show } = useGame.getState()
  const signals = readSignals()
  const canCall = !shown && hand.some((dealt) => dealt.bluff)

  return (
    <section id="cgi-donne" aria-labelledby="cgi-donne-titre" className="cgi-bande">
      <div className="cgi-colonne">
        <h2 id="cgi-donne-titre" tabIndex={-1}>
          La donne
        </h2>
        <div className="cgi-obscura">
          <p className="cgi-obscura-nom">
            <span aria-hidden className="cgi-stenope" />
            Obscura, croupière
          </p>
          {/* Ce qu'elle dit est affiché ET annoncé : un seul texte, pour tout le monde. */}
          <p role="status" className="cgi-obscura-ligne">
            <span aria-hidden className="cgi-invite">
              obscura ›
            </span>{' '}
            {typo(line)}
          </p>
        </div>

        {/* Le tapis, et sa devise imprimée comme sur une vraie table : ici, elle dit la règle de la Maison. */}
        <div className="cgi-tapis">
          <p className="cgi-tapis-devise">Aucune mise · toutes les cartes sont offertes · la Maison s’adapte toujours</p>
        {hand.length > 0 ? (
          <ul className="cgi-main">
            {hand.map((dealt, i) => {
              const card = cardById(dealt.id)
              return (
                <li key={dealt.id} style={{ '--i': i } as CSSProperties}>
                  <CardFace card={card}>
                    <p className="cgi-cote">
                      <span>Cote d’Obscura</span>
                      <b>{percent(dealt.p)}</b>
                      <span aria-hidden className="cgi-jauge">
                        <span style={{ width: share(dealt.p) }} />
                      </span>
                    </p>
                    {shown ? (
                      <p className="cgi-raison" data-bluff={dealt.bluff || undefined}>
                        {dealt.bluff && <strong className="cgi-tampon">Bluff</strong>}
                        {typo(explain(dealt, signals))}
                        {called?.id === dealt.id && <em> {called.right ? 'Vous l’aviez vu.' : 'Vous l’aviez désignée à tort.'}</em>}
                      </p>
                    ) : (
                      <p className="cgi-raison cgi-raison-cachee">{typo('Sa raison : face cachée.')}</p>
                    )}
                  </CardFace>
                  <div className="cgi-actions">
                    <button type="button" className="cgi-bouton" onClick={() => keep(dealt.id)} aria-label={`Garder la carte ${card.name}`}>
                      Garder
                    </button>
                    <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={() => fold(dealt.id)} aria-label={typo(`Se coucher : écarter la carte ${card.name}`)}>
                      Se coucher
                    </button>
                    {canCall && (
                      // Une accusation, pas un constat : seule l'une des cartes est un bluff, à deviner.
                      <button type="button" className="cgi-bouton cgi-bouton-bluff" onClick={() => call(dealt.id)} aria-label={`Accuser Obscura de bluffer sur ${card.name}`}>
                        {typo('Bluff ?')}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="cgi-vide">{typo('La table est vide. Demandez une nouvelle donne : Obscura la recalcule avec ce qu’elle a vu depuis.')}</p>
        )}
        </div>

        <div className="cgi-rail">
          {hand.length > 1 && (
            <button type="button" className="cgi-bouton" onClick={allIn}>
              {typo(`Tapis : garder ${hand.length === 2 ? 'les deux' : 'les trois'}`)}
            </button>
          )}
          {hand.length > 0 && !shown && (
            <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={show}>
              {typo('Cartes sur table : voir ses raisons')}
            </button>
          )}
          <button type="button" className={`cgi-bouton ${hand.length ? 'cgi-bouton-clair' : ''}`} onClick={() => deal()}>
            Nouvelle donne
          </button>
        </div>
      </div>
    </section>
  )
}

// Votre jeu : les cartes gardées. Elles règlent tout le musée, et le régleront encore à la prochaine visite.
export function Play() {
  const active = useGame((s) => s.active)
  const drop = useGame((s) => s.drop)
  const combo = evaluateHand(active)

  return (
    <section id="cgi-jeu" aria-labelledby="cgi-jeu-titre" className="cgi-bande cgi-bande-lavande">
      <div className="cgi-colonne">
        <h2 id="cgi-jeu-titre" tabIndex={-1}>
          Votre jeu
        </h2>
        <p className="cgi-texte">
          {active.length
            ? typo(`${active.length > 1 ? `${active.length} cartes en jeu` : 'Une carte en jeu'} : le musée est réglé ainsi, et le restera à votre prochaine visite.`)
            : typo('Aucune carte en jeu : le musée est tel que ses auteurs l’ont dessiné. Gardez une carte, et toutes les salles changent d’un coup.')}
        </p>
        {combo && (
          <p className="cgi-combo">
            <strong>{combo.name}</strong> {typo(combo.description)}
          </p>
        )}
        {active.length > 0 && (
          <ul className="cgi-jeu">
            {active.map((id) => {
              const card = cardById(id)
              return (
                <li key={id}>
                  <CardFace card={card} small>
                    <button type="button" className="cgi-bouton cgi-bouton-clair" onClick={() => drop(id)} aria-label={`Retirer la carte ${card.name}`}>
                      Retirer
                    </button>
                  </CardFace>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
