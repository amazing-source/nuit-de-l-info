import { CARD_IDS, type CardId } from './ids'

// Le ticket de caisse, comme celui qu'on encaisse en quittant un casino. Ici, les gains sont vos réglages :
// les cartes gardées tiennent dans un code court, à recopier ou à ouvrir en lien sur un autre appareil.
// Sans compte et sans serveur : tout est dans le code. Format : 2046-<cartes en base 36>-<clé>, par exemple 2046-1F-7.

const checksum = (mask: number) => ((mask * 7 + 3) % 36).toString(36).toUpperCase()

export function encodeTicket(active: readonly CardId[]): string {
  const mask = CARD_IDS.reduce((m, id, i) => (active.includes(id) ? m | (1 << i) : m), 0)
  return `2046-${mask.toString(36).toUpperCase().padStart(2, '0')}-${checksum(mask)}`
}

export function decodeTicket(code: string): CardId[] | null {
  const match = /^(?:2046-?)?([0-9A-Z]{1,2})-?([0-9A-Z])$/.exec(code.trim().toUpperCase())
  if (!match) return null
  const mask = Number.parseInt(match[1], 36)
  if (mask >= 1 << CARD_IDS.length || checksum(mask) !== match[2]) return null
  return CARD_IDS.filter((_, i) => mask & (1 << i))
}

// L'adresse qui règle le musée d'un coup, sur n'importe quel appareil.
export function ticketLink(active: readonly CardId[], href: string): string {
  const url = new URL(href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('ticket', encodeTicket(active))
  return url.toString()
}

// Le code-barres du ticket : la largeur de chaque barre vient des caractères du code.
export const bars = (code: string) => [...code].flatMap((character) => [1 + (character.codePointAt(0)! % 3), 1 + ((character.codePointAt(0)! >> 2) % 2)])

// Un ticket arrivé par l'adresse (/?ticket=…) : on le lit, puis on l'en retire,
// pour qu'un rechargement de la page ne l'encaisse pas une seconde fois.
export function consumeTicket(win: { location: { href: string }; history: Pick<History, 'replaceState' | 'state'> }): string | null {
  const url = new URL(win.location.href)
  const code = url.searchParams.get('ticket')
  if (code === null) return null
  url.searchParams.delete('ticket')
  win.history.replaceState(win.history.state, '', url)
  return code
}
