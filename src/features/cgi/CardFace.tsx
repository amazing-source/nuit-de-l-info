import type { ReactNode } from 'react'
import { typo } from '../musee/data/stops'
import { FAMILIES, type Card } from './cards'
import type { CardId } from './ids'

// Une carte de la Maison, dessinée comme une vraie carte à jouer : le rang et la couleur dans deux coins,
// un pictogramme au centre. Les pictogrammes sont tracés ici, au trait : aucune image, aucun émoji.
const PICTOS: Record<CardId, string[]> = {
  'cartel-geant': ['M2.5 19l3.2-8.5L8.9 19', 'M3.7 16h4', 'M10.5 19L15.8 5l5.3 14', 'M12.5 14.2h6.6'],
  'lecture-facile': ['M12 6.5C10 5 7.5 4.5 4 4.8v13c3.5-.3 6 .2 8 1.7 2-1.5 4.5-2 8-1.7v-13c-3.5-.3-6 .2-8 1.7z', 'M12 6.5v13'],
  'contraste-royal': ['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17z'],
  'pleine-lumiere': ['M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', 'M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8'],
  'visite-lente': ['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17z', 'M9.8 8.5v7M14.2 8.5v7'],
  'salle-calme': ['M19.5 14.2A8 8 0 1 1 9.8 4.5a6.4 6.4 0 0 0 9.7 9.7z'],
  'temps-suspendu': ['M7 3.5h10M7 20.5h10', 'M8 3.5v3.2c0 2.2 4 3.3 4 5.3s-4 3.1-4 5.3v3.2', 'M16 3.5v3.2c0 2.2-4 3.3-4 5.3s4 3.1 4 5.3v3.2'],
  'grandes-portes': ['M6.5 20.5v-16h11v16', 'M4 20.5h16', 'M14.2 12.2v1'],
  'fil-d-ariane': ['M3.5 8.5v-3h3.5M17 5.5h3.5v3M20.5 15.5v3H17M7 18.5H3.5v-3', 'M8 12h8'],
  audioguide: ['M4.5 14v-2a7.5 7.5 0 0 1 15 0v2', 'M4.5 14H7v5.5H5.5a1 1 0 0 1-1-1z', 'M19.5 14H17v5.5h1.5a1 1 0 0 0 1-1z'],
}
// La moitié pleine du disque de « Contraste royal ».
const FILLED: Partial<Record<CardId, string>> = { 'contraste-royal': 'M12 3.5a8.5 8.5 0 0 1 0 17z' }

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
