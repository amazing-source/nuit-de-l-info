import { baseSupabase } from '../src/features/mcp/base.js'
import { repondre } from '../src/features/mcp/http.js'
import { creerJetons, creerLimiteur, journalConsole } from '../src/features/mcp/securite.js'

// Le serveur MCP du musée, en ligne : une fonction Vercel à l'adresse /mcp (voir vercel.json et docs/MCP.md).
// Tout le travail est dans src/features/mcp ; ici, on ne fait que lui donner la base de données et ses réglages.
// La base est jointe avec la clé publique du site, celle que le navigateur de chaque visiteur a déjà :
// le serveur ne peut rien faire de plus qu'un visiteur. `MCP_CLE`, si elle est définie, protège l'outil qui agit.
// `MCP_SECRET`, s'il est défini, signe les confirmations de la même façon sur toutes les instances.

const limiteur = creerLimiteur()
const jetons = creerJetons(process.env.MCP_SECRET || undefined)

const servir = (requete: Request) =>
  repondre(requete, {
    base: baseSupabase(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY),
    limiteur,
    jetons,
    journal: journalConsole,
    cle: process.env.MCP_CLE || undefined,
  })

export { servir as DELETE, servir as GET, servir as OPTIONS, servir as POST }
