// La mémoire collective du musée, vue du serveur : la table `ancrages` et la fonction `ancrer` de la base
// (supabase/migrations), par l'API REST de Supabase. Le serveur n'a que la clé publique du site : il ne peut
// rien faire de plus qu'un visiteur. La base elle-même refuse tout autre identifiant que les cinq souvenirs connus.

export type Base = {
  // Le total de chaque souvenir, ou null si la base n'a pas répondu.
  lire: () => Promise<Record<string, number> | null>
  // Ajoute 1 au compteur d'un souvenir. Renvoie le nouveau total, ou null si la base n'a pas répondu.
  ancrer: (id: string) => Promise<number | null>
}

const DELAI = 4000

export function baseSupabase(url: string | undefined, cle: string | undefined, requete: typeof fetch = fetch): Base | null {
  if (!url || !cle) return null
  const entetes = { apikey: cle, Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' }
  const appeler = async (chemin: string, init: RequestInit): Promise<unknown> => {
    try {
      const reponse = await requete(`${url}/rest/v1/${chemin}`, { ...init, headers: entetes, signal: AbortSignal.timeout(DELAI) })
      return reponse.ok ? await reponse.json() : null
    } catch {
      return null
    }
  }
  return {
    async lire() {
      const lignes = await appeler('ancrages?select=piece,total', { method: 'GET' })
      if (!Array.isArray(lignes)) return null
      const totaux: Record<string, number> = {}
      for (const ligne of lignes as { piece?: unknown; total?: unknown }[]) {
        if (typeof ligne.piece === 'string' && Number.isFinite(Number(ligne.total))) totaux[ligne.piece] = Number(ligne.total)
      }
      return totaux
    },
    async ancrer(id) {
      const total = await appeler('rpc/ancrer', { method: 'POST', body: JSON.stringify({ p_piece: id }) })
      return typeof total === 'number' && Number.isFinite(total) ? total : null
    },
  }
}
