import type { Base } from './base.js'
import { ERREUR, SERVEUR, traiter, VERSIONS, type Reponse } from './protocole.js'
import type { Jetons, Journal, Limiteur } from './securite.js'

// Le transport HTTP du serveur MCP (« Streamable HTTP ») : un seul point d'entrée, qui ne reçoit que des POST,
// un message JSON-RPC par requête, et répond en JSON. Avant de regarder le message, il vérifie d'où vient la
// requête (en-tête Origin), son type, sa taille et son débit.

export type Environnement = {
  base: Base | null
  limiteur: Limiteur
  // Signe les confirmations de l'outil qui agit.
  jetons: Jetons
  // Où écrire le journal d'audit (rien si absent).
  journal?: Journal
  // Si elle est définie, l'outil qui agit exige cette clé (Authorization: Bearer …).
  cle?: string
  horloge?: () => number
}

// Où lire comment brancher un assistant sur ce serveur.
export const DOCUMENTATION = 'https://github.com/amazing-source/nuit-de-l-info/blob/main/docs/MCP.md'

// Un message MCP tient en quelques centaines d'octets : au-delà de 16 Ko, ce n'en est pas un.
export const TAILLE_MAX = 16_384
// Par adresse : soixante requêtes par minute.
const DEBIT = { max: 60, fenetre: 60_000 }

const SECURITE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' }

// Un navigateur annonce d'où part la requête (Origin). On n'accepte que le site lui-même et les outils lancés
// sur la machine du développeur (localhost) : une page web quelconque ne peut pas piloter le serveur dans le dos
// de son visiteur. Les clients MCP qui ne sont pas des navigateurs n'envoient pas cet en-tête.
export function origineAdmise(origine: string | null, site: string) {
  if (origine === null) return true
  if (origine === site) return true
  return /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(origine)
}

// L'adresse du client : la première de la chaîne que la plateforme transmet.
export const adresseDe = (entetes: Headers) => (entetes.get('x-forwarded-for') ?? '').split(',')[0].trim() || entetes.get('x-real-ip') || 'inconnue'

function repondreJson({ statut, corps, entetes }: Reponse, cors: Record<string, string>) {
  return new Response(corps === null ? null : JSON.stringify(corps), {
    status: statut,
    headers: { ...SECURITE, ...cors, ...(corps === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }), ...entetes },
  })
}

const refus = (statut: number, code: number, message: string, entetes?: Record<string, string>): Reponse => ({
  statut,
  corps: { jsonrpc: '2.0', id: null, error: { code, message } },
  ...(entetes ? { entetes } : {}),
})

export async function repondre(requete: Request, environnement: Environnement): Promise<Response> {
  const site = new URL(requete.url).origin
  const origine = requete.headers.get('origin')
  // 1. D'où vient la requête.
  if (!origineAdmise(origine, site)) return repondreJson(refus(403, ERREUR.requete, 'Origine refusée : ce serveur ne répond qu’au site du musée et aux outils locaux.'), {})
  const cors: Record<string, string> = origine ? { 'Access-Control-Allow-Origin': origine } : {}

  // 2. La méthode HTTP. Le protocole n'utilise que POST ; OPTIONS sert aux navigateurs avant un POST.
  if (requete.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...SECURITE,
        ...cors,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Method, Mcp-Name',
        'Access-Control-Max-Age': '600',
      },
    })
  }
  if (requete.method !== 'POST') {
    return repondreJson(
      {
        statut: 405,
        corps: {
          serveur: SERVEUR.title,
          message: 'Ceci est un serveur MCP (Model Context Protocol) : il se branche dans un assistant IA et ne reçoit que des requêtes POST.',
          versions: VERSIONS,
          documentation: DOCUMENTATION,
        },
        entetes: { Allow: 'POST, OPTIONS' },
      },
      cors,
    )
  }

  // 3. Le débit, par adresse.
  const maintenant = (environnement.horloge ?? Date.now)()
  const ip = adresseDe(requete.headers)
  const debit = environnement.limiteur.permis(`appel:${ip}`, DEBIT.max, DEBIT.fenetre, maintenant)
  if (!debit.ok) return repondreJson(refus(429, ERREUR.debit, `Trop de requêtes : réessayez dans ${debit.attendre} secondes.`, { 'Retry-After': String(debit.attendre) }), cors)

  // 4. Le corps : du JSON, pas trop gros, bien formé.
  if (!(requete.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return repondreJson(refus(415, ERREUR.requete, 'Le corps doit être du JSON (Content-Type: application/json).'), cors)
  }
  const texte = await requete.text()
  if (texte.length > TAILLE_MAX) return repondreJson(refus(413, ERREUR.requete, 'Requête trop volumineuse.'), cors)
  let message: unknown
  try {
    message = JSON.parse(texte)
  } catch {
    return repondreJson(refus(400, ERREUR.analyse, 'Le corps n’est pas du JSON valide.'), cors)
  }

  // 5. Le protocole. Avec « ?lecture-seule » dans l'adresse, l'outil qui agit n'existe pas pour ce client.
  const reponse = await traiter(
    message,
    {
      version: requete.headers.get('mcp-protocol-version'),
      methode: requete.headers.get('mcp-method'),
      nom: requete.headers.get('mcp-name'),
      autorisation: requete.headers.get('authorization'),
    },
    {
      origine: site,
      base: environnement.base,
      limiteur: environnement.limiteur,
      jetons: environnement.jetons,
      journal: environnement.journal ?? (() => undefined),
      ip,
      maintenant,
      cle: environnement.cle,
      lectureSeule: new URL(requete.url).searchParams.has('lecture-seule'),
    },
  )
  return repondreJson(reponse, cors)
}
