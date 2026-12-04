import type { ReactNode } from 'react'
import { typo } from '../musee/data/stops'
import { FAMILIES, type Card } from './cards'
import type { CardId } from './ids'
import { FILLED, PICTOS } from './pictos'

// Une carte de la Maison, dessinée comme une vraie carte à jouer : le rang et la couleur dans deux coins,
// un pictogramme au centre.
export function Picto({ id }: { id: CardId }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="cgi-picto">
      {FILLED[id] && <path d={FILLED[id]} className="cgi-picto-plein" />}
      {PICTOS[id].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export default function CardFace({ card, small, children }: { card: Card; small?: boolean; children?: ReactNode }) {
  const family = FAMILIES[card.family]
  const corner = (
    <>
      <b>{card.rank}</b>
      <span>{family.suit}</span>
    </>
  )
  return (
    <div className="cgi-carte" data-famille={card.family} data-petite={small || undefined}>
      <span aria-hidden className="cgi-carte-coin">
        {corner}
      </span>
      <span aria-hidden className="cgi-carte-coin cgi-carte-coin-bas">
        {corner}
      </span>
      <Picto id={card.id} />
      <p className="cgi-carte-famille">
        {family.label}
        <span className="sr-only">
          , {card.rank === 'A' ? 'as' : card.rank} {family.of}
        </span>
      </p>
      <h3 className="cgi-carte-nom">{card.name}</h3>
      <p className="cgi-carte-effet">{typo(card.effect)}</p>
      {children}
    </div>
  )
}
