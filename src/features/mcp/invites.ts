import { CLES_THEMES } from './musee.js'

// Les prompts du serveur MCP (« invites ») : des débuts de conversation prêts à l'emploi, que la personne choisit
// dans son client (une commande « / » dans Claude Code, un menu ailleurs). Ils ne font rien eux-mêmes : ils disent
// à l'assistant comment se servir des outils du musée pour une visite guidée ou pour un jeu.

export type Invite = {
  name: string
  title: string
  description: string
  arguments: { name: string; description: string; required: boolean }[]
  texte: (arguments_: Record<string, string>) => string
}

const ACCORD = 'N’ancre rien sans mon accord explicite.'

export const INVITES: Invite[] = [
  {
    name: 'visite_guidee',
    title: 'Visite guidée du musée',
    description:
      'Une visite guidée de « Souvenirs du futur », racontée par l’assistant à partir des vraies pièces du musée, de la plus ancienne à la plus récente, ' +
      'avec pour chacune un lien qui conduit l’embarcation devant elle. Facultatif : un thème.',
    arguments: [{ name: 'theme', description: `Un thème parmi : ${CLES_THEMES.join(', ')}. Vide : tout le musée.`, required: false }],
    texte: ({ theme }) => {
      const sujet = theme ? `, sur le thème « ${theme} »` : ''
      const filtre = theme ? ` (theme : ${theme})` : ''
      return (
        `Fais-moi une visite guidée du musée « Souvenirs du futur »${sujet}. ` +
        `Avec l’outil chercher_dans_le_musee${filtre}, choisis cinq pièces, de la plus ancienne à la plus récente, en mêlant archives réelles et souvenirs du futur. ` +
        'Lis chacune avec lire_une_piece, puis présente-la en trois phrases au plus : son année, ce qu’elle raconte, et si c’est un fait réel (avec sa source) ou un souvenir imaginé. ' +
        'Donne son lien : il ouvre le musée devant elle. Termine par la mémoire collective (lire_la_memoire_collective) et demande-moi si je veux ancrer un souvenir. ' +
        ACCORD
      )
    },
  },
  {
    name: 'archive_ou_souvenir',
    title: 'Jeu : archive ou souvenir du futur ?',
    description:
      'Un jeu en cinq manches : l’assistant lit le cartel d’une pièce sans dire son année, et la personne devine si c’est un fait réel (archive, jusqu’en 2026) ' +
      'ou un souvenir du futur imaginé. Pour apprendre à distinguer le vrai de l’inventé, avec les sources à la fin de chaque manche.',
    arguments: [],
    texte: () =>
      'Jouons à « Archive ou souvenir ? » avec le musée « Souvenirs du futur ». Avec chercher_dans_le_musee, choisis cinq pièces, archives réelles et souvenirs du futur mêlés, dans le désordre. ' +
      'À chaque manche, lis-moi le cartel d’une pièce sans son année ni son genre, et sans son titre s’il la trahit ; je réponds « archive » (fait réel et sourcé, jusqu’en 2026) ou « souvenir » (imaginé, après 2026). ' +
      'Dis-moi ensuite si j’ai raison, puis, avec lire_une_piece, l’année, la source du fait réel ou le fait réel de 2026 dont part le souvenir, et le lien de la pièce. ' +
      'Compte les points ; à la fin, dis-moi ce qui m’a trompé. ' +
      ACCORD,
  },
]

export const inviteDe = (nom: string) => INVITES.find((invite) => invite.name === nom)

// Les arguments d'un prompt sont des textes. On refuse ce qui n'est pas décrit, et un thème inconnu.
export function argumentsDe(invite: Invite, recus: unknown): Record<string, string> | string {
  const objet = recus ?? {}
  if (typeof objet !== 'object' || Array.isArray(objet)) return 'Les arguments doivent être un objet.'
  const valeurs: Record<string, string> = {}
  for (const [nom, valeur] of Object.entries(objet as Record<string, unknown>)) {
    if (!invite.arguments.some((argument) => argument.name === nom)) return `Argument inconnu : « ${nom.slice(0, 40).replace(/\s+/g, ' ')} ».`
    if (typeof valeur !== 'string') return `« ${nom} » doit être un texte.`
    if (valeur !== '') valeurs[nom] = valeur
  }
  if (valeurs.theme !== undefined && !CLES_THEMES.includes(valeurs.theme)) return `« theme » doit être l’une de ces valeurs : ${CLES_THEMES.join(', ')}.`
  return valeurs
}
