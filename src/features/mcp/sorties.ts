// La forme des données structurées que renvoie chaque outil (`outputSchema`, depuis 2025-06-18) : le client peut
// les vérifier, et le modèle sait d'avance quels champs il recevra. Les tests vérifient chaque résultat contre elles.

export type SchemaSortie = { type: 'object'; properties: Record<string, unknown>; required: string[]; additionalProperties: false }

const texte = (description?: string) => ({ type: 'string', ...(description ? { description } : {}) })
const entier = (description?: string) => ({ type: 'integer', ...(description ? { description } : {}) })
const objet = (properties: Record<string, unknown>, required: string[]): SchemaSortie => ({ type: 'object', properties, required, additionalProperties: false })

const LIEN = texte('Adresse qui ouvre le musée devant la pièce.')

const RESUME = {
  id: texte('Identifiant de la pièce, pour lire_une_piece.'),
  annee: entier(),
  titre: texte(),
  genre: texte('« archive : fait réel, sourcé » ou « souvenir du futur : imaginé ».'),
  theme: texte(),
  cartel: texte(),
  lien: LIEN,
}
const CLES_RESUME = Object.keys(RESUME)

export const SORTIES = {
  chercher: objet({ pieces: { type: 'array', items: objet(RESUME, CLES_RESUME) } }, ['pieces']),
  lire: objet(
    {
      ...RESUME,
      famille: texte(),
      histoire: texte(),
      qui: texte(),
      faits: { type: 'array', items: objet({ titre: texte(), texte: texte(), source: texte() }, ['titre', 'texte']) },
      source: objet({ titre: texte(), adresse: texte() }, ['titre', 'adresse']),
      point_de_depart_reel: objet({ fait: texte(), titre: texte(), adresse: texte() }, ['fait', 'titre', 'adresse']),
    },
    [...CLES_RESUME, 'famille', 'histoire', 'qui', 'faits'],
  ),
  memoire: objet(
    { souvenirs: { type: 'array', items: objet({ id: texte(), annee: entier(), titre: texte(), ancrages: entier(), lien: LIEN }, ['id', 'annee', 'titre', 'ancrages', 'lien']) }, total: entier() },
    ['souvenirs', 'total'],
  ),
  ancrer: objet(
    {
      etat: { type: 'string', enum: ['confirmation_requise', 'annule', 'ancre'] },
      id: texte(),
      confirmation_attendue: texte('Jeton à usage unique à rendre dans « confirmation », après l’accord de la personne.'),
      valable_secondes: entier(),
      total: entier('Nouveau total du compteur public.'),
      lien: LIEN,
    },
    ['etat'],
  ),
  obscura: objet(
    {
      etat: { type: 'string', enum: ['projection', 'refusee'] },
      reponse: { type: 'array', items: texte() },
      billet: texte(),
      lien: texte('Adresse où le site tape la requête tout seul, puis emmène au musée.'),
      motif: texte(),
    },
    ['etat'],
  ),
}
