// La vérification des entrées d'un outil. Chaque outil décrit ses arguments par un schéma (le sous-ensemble de
// JSON Schema dont on a besoin) ; rien n'atteint le code de l'outil sans avoir passé ce contrôle :
// un objet, aucune propriété inconnue, les obligatoires présentes, chaque valeur du bon type et dans ses bornes.

export type Propriete =
  | { type: 'string'; description: string; enum?: readonly string[]; minLength?: number; maxLength?: number }
  | { type: 'integer'; description: string; minimum: number; maximum: number; default?: number }

export type Schema = {
  type: 'object'
  properties: Record<string, Propriete>
  required?: readonly string[]
  additionalProperties: false
}

export type Arguments = Record<string, string | number | undefined>

type Verdict = { ok: true; arguments_: Arguments } | { ok: false; erreur: string }

function verifier(nom: string, regle: Propriete, valeur: unknown): string | null {
  if (regle.type === 'integer') {
    if (typeof valeur !== 'number' || !Number.isInteger(valeur)) return `« ${nom} » doit être un nombre entier.`
    if (valeur < regle.minimum || valeur > regle.maximum) return `« ${nom} » doit être entre ${regle.minimum} et ${regle.maximum}.`
    return null
  }
  if (typeof valeur !== 'string') return `« ${nom} » doit être un texte.`
  if (valeur.length < (regle.minLength ?? 0)) return `« ${nom} » est trop court (${regle.minLength} caractère au moins).`
  if (valeur.length > (regle.maxLength ?? 200)) return `« ${nom} » est trop long (${regle.maxLength ?? 200} caractères au plus).`
  if (regle.enum && !regle.enum.includes(valeur)) return `« ${nom} » doit être l'une de ces valeurs : ${regle.enum.join(', ')}.`
  return null
}

export function valider(schema: Schema, valeur: unknown): Verdict {
  if (valeur === undefined || valeur === null) valeur = {}
  if (typeof valeur !== 'object' || Array.isArray(valeur)) return { ok: false, erreur: 'Les arguments doivent être un objet.' }
  const recu = valeur as Record<string, unknown>
  for (const nom of Object.keys(recu)) {
    // Le nom vient de l'appelant : on ne le répète que raccourci, et sans retour à la ligne.
    if (!Object.hasOwn(schema.properties, nom)) return { ok: false, erreur: `Argument inconnu : « ${nom.slice(0, 40).replace(/\s+/g, ' ')} ».` }
  }
  const arguments_: Arguments = {}
  for (const [nom, regle] of Object.entries(schema.properties)) {
    if (recu[nom] === undefined) {
      if (schema.required?.includes(nom)) return { ok: false, erreur: `Il manque l'argument « ${nom} ».` }
      continue
    }
    const erreur = verifier(nom, regle, recu[nom])
    if (erreur) return { ok: false, erreur }
    arguments_[nom] = recu[nom] as string | number
  }
  return { ok: true, arguments_ }
}
