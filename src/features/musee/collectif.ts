// La mémoire collective : combien de visiteurs ont ancré chaque souvenir du futur
// (table `ancrages` et fonction `ancrer`, voir supabase/migrations).
// Tout est facultatif : sans base de données, ou hors ligne, le musée marche pareil
// et n'affiche simplement pas ces chiffres. Aucune donnée personnelle n'est envoyée.

type Reponse<T> = PromiseLike<{ data: T | null; error: unknown }>

// Le peu du client Supabase dont on se sert ici : les tests en fournissent un faux.
export type Base = {
  rpc: (fonction: 'ancrer', arguments_: { p_piece: string }) => Reponse<number>
  from: (table: 'ancrages') => { select: (colonnes: string) => Reponse<{ piece: string; total: number }[]> }
}

// Le client n'est chargé qu'au premier besoin : il reste hors du chunk principal.
let client: Promise<Base | null> | null = null
const charger = () =>
  (client ??= import('../../lib/supabase').then(
    (module) => module.supabase as unknown as Base | null,
    () => null,
  ))

// Ajoute 1 au compteur d'un souvenir. Renvoie le nouveau total, ou null si la base n'a pas répondu.
export async function compterAncrage(piece: string, base: Promise<Base | null> = charger()): Promise<number | null> {
  try {
    const { data, error } = (await (await base)?.rpc('ancrer', { p_piece: piece })) ?? { data: null, error: null }
    return error || typeof data !== 'number' ? null : data
  } catch {
    return null
  }
}

// Le total de chaque souvenir, ou null si la base n'a pas répondu.
export async function lireAncrages(base: Promise<Base | null> = charger()): Promise<Record<string, number> | null> {
  try {
    const { data, error } = (await (await base)?.from('ancrages').select('piece, total')) ?? { data: null, error: null }
    if (error || !data) return null
    return Object.fromEntries(data.map(({ piece, total }) => [piece, Number(total)]))
  } catch {
    return null
  }
}

// « 1re », « 128e » : le rang du visiteur qui vient d'ancrer.
export const rang = (total: number) => (total === 1 ? '1re' : `${total}e`)
