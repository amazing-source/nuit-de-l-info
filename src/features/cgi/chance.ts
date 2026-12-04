import { prng } from '../musee/hasard'

// Le hasard de la Maison : le générateur à graine du musée, amorcé par la source de hasard du navigateur.
// Une donne et un lancer de roulette ne sont donc jamais les mêmes d'une visite à l'autre.
export function seed(source: Pick<Crypto, 'getRandomValues'> | undefined = globalThis.crypto) {
  try {
    return source!.getRandomValues(new Uint32Array(1))[0]
  } catch {
    // Pas de source de hasard (très vieux navigateur) : l'heure fait une graine acceptable pour un jeu.
    return Date.now() % 0x100000000
  }
}

export const chance = prng(seed())
