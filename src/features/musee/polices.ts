import { MAINTENANT } from './data/stops'

// La police suit le temps. Jusqu'en 2014, les gros pixels des vieux écrans ; jusqu'au présent, la serif du papier ;
// dans le futur, une police géométrique aux coins coupés. Les deux polices dessinées pour le musée
// (Pixel 2006 et Futur 2046) sont dans public/fonts ; la feuille de style choisit selon `data-ere`.

export type Ere = 'pixel' | 'papier' | 'futur'

// La dernière année des gros pixels.
export const FIN_DES_PIXELS = 2014

export function ereTypo(annee: number): Ere {
  if (annee <= FIN_DES_PIXELS) return 'pixel'
  return annee <= MAINTENANT ? 'papier' : 'futur'
}
