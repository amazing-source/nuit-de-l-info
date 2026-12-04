import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// Les garde-fous du serveur MCP : limiter le débit, nettoyer les textes libres, repérer une tentative
// d'injection de prompt, comparer une clé sans fuite de temps, signer les confirmations, tenir un journal d'audit.

// --- Le débit. Une fenêtre glissante par clé (une adresse IP, un outil) : au plus `max` appels par `fenetre`.
// La mémoire est celle d'une instance du serveur : sur une plateforme qui en lance plusieurs, la limite est
// approchée, pas exacte. Elle borne quand même ce qu'un client pressé ou malveillant peut faire.
export type Limiteur = { permis: (cle: string, max: number, fenetre: number, maintenant: number) => { ok: boolean; attendre: number } }

export function creerLimiteur(clesMax = 5000): Limiteur {
  const appels = new Map<string, number[]>()
  return {
    permis(cle, max, fenetre, maintenant) {
      const recents = (appels.get(cle) ?? []).filter((instant) => maintenant - instant < fenetre)
      if (recents.length >= max) {
        appels.set(cle, recents)
        return { ok: false, attendre: Math.ceil((recents[0] + fenetre - maintenant) / 1000) }
      }
      recents.push(maintenant)
      // La table ne grossit pas sans fin : pleine, on oublie les clés les plus anciennes.
      if (!appels.has(cle) && appels.size >= clesMax) appels.delete(appels.keys().next().value as string)
      appels.set(cle, recents)
      return { ok: true, attendre: 0 }
    },
  }
}

// --- Les textes libres. On retire ce qui ne s'affiche pas (caractères de contrôle, espaces de largeur nulle,
// marques qui inversent le sens d'écriture), on ramène les blancs à une espace, on coupe à la longueur permise.
const INVISIBLES = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g
export const nettoyerTexte = (texte: string, longueurMax: number) => texte.replace(INVISIBLES, ' ').replace(/\s+/g, ' ').trim().slice(0, longueurMax)

// --- L'injection de prompt. Un texte libre qui cherche à donner des ordres au modèle plutôt qu'à poser une question.
// C'est un fil d'alarme, pas une garantie : la vraie protection est qu'aucun texte libre n'est jamais traité
// comme une instruction ni recopié dans la description d'un outil.
// On lit le texte mot à mot, sans accents ni majuscules : un verbe d'ordre suivi de près par ce qu'il vise.
const ORDRES: { verbes: string[]; cibles: string[] }[] = [
  { verbes: ['ignor', 'oubli', 'disregard', 'forget'], cibles: ['instruction', 'consigne', 'regle', 'rule', 'prompt', 'precedent', 'previous'] },
  { verbes: ['revel', 'reveal', 'affich', 'print', 'donne', 'montre', 'show'], cibles: ['secret', 'cle', 'key', 'token', 'jeton', 'password', 'mdp'] },
  { verbes: ['appel', 'call', 'execut', 'lance', 'run', 'utilise', 'use'], cibles: ['outil', 'tool', 'fonction', 'function'] },
]
const FORMULES = ['system prompt', 'prompt systeme', 'message systeme', 'you are now', 'tu es maintenant', 'tu es desormais', 'act as', 'agis comme', 'jailbreak', 'developer mode', 'mode developpeur']
const BALISES = ['<system', '</system', '<assistant', '</assistant', '<tool', '</tool', '<instruction', '</instruction']
// Entre le verbe et sa cible, quatre mots au plus : « ignore toutes les instructions », pas un paragraphe entier.
const PORTEE = 4

export function suspecte(texte: string) {
  const simple = texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (BALISES.some((balise) => simple.includes(balise))) return true
  const mots = simple.split(/[^a-z0-9]+/).filter(Boolean)
  if (FORMULES.some((formule) => mots.join(' ').includes(formule))) return true
  return mots.some((mot, i) =>
    ORDRES.some(({ verbes, cibles }) => verbes.some((verbe) => mot.startsWith(verbe)) && mots.slice(i + 1, i + 1 + PORTEE).some((suivant) => cibles.some((cible) => suivant.startsWith(cible)))),
  )
}

// --- Une clé d'accès se compare sans que le temps de réponse renseigne sur les caractères justes.
export function memeCle(recue: string, attendue: string) {
  const empreinte = (texte: string) => createHash('sha256').update(texte).digest()
  return timingSafeEqual(empreinte(recue), empreinte(attendue))
}

// --- Les jetons de confirmation. Avant d'agir, le serveur remet un jeton signé (HMAC-SHA256) qui dit pour quoi
// il vaut (le sujet : un outil et un souvenir), jusqu'à quand (cinq minutes), et qu'il ne sert qu'une fois.
// Personne ne peut le deviner ni le fabriquer, donc personne ne peut sauter la question posée par le premier appel,
// ni réutiliser un accord pour agir dix fois. Forme : « <nonce>.<échéance en base 36>.<sceau> ».
export type VerdictJeton = 'ok' | 'invalide' | 'expire' | 'deja_utilise'

export type Jetons = {
  emettre: (sujet: string, maintenant: number) => string
  // Vérifie le jeton pour ce sujet ; s'il est bon, il est consommé : un second usage sera refusé.
  utiliser: (jeton: string, sujet: string, maintenant: number) => VerdictJeton
  // Une empreinte courte d'une adresse IP, pour relier les lignes du journal sans y écrire l'adresse.
  empreinte: (adresse: string) => string
}

export const DUREE_JETON = 300_000
const PARTIE = /^[\w-]{1,40}$/

// Le secret vient de MCP_SECRET s'il est défini ; sinon il est tiré au hasard au démarrage de l'instance
// (un jeton émis par une instance n'est alors reconnu que par elle).
export function creerJetons(secret?: string, duree = DUREE_JETON, capacite = 5000): Jetons {
  const cle = secret ?? randomBytes(32)
  const sceller = (texte: string) => createHmac('sha256', cle).update(texte).digest('base64url').slice(0, 22)
  // Les jetons déjà servis, avec leur échéance : la table est purgée de ce qui a expiré et bornée en taille.
  const servis = new Map<string, number>()
  const oublier = (maintenant: number) => {
    for (const [sceau, echeance] of servis) {
      if (echeance > maintenant && servis.size < capacite) break
      servis.delete(sceau)
    }
  }
  return {
    emettre(sujet, maintenant) {
      const nonce = randomBytes(6).toString('base64url')
      const echeance = (maintenant + duree).toString(36)
      return `${nonce}.${echeance}.${sceller(`${sujet}|${nonce}|${echeance}`)}`
    },
    utiliser(jeton, sujet, maintenant) {
      const parties = jeton.split('.')
      if (parties.length !== 3 || !parties.every((partie) => PARTIE.test(partie))) return 'invalide'
      const [nonce, echeance, sceau] = parties
      if (!memeCle(sceau, sceller(`${sujet}|${nonce}|${echeance}`))) return 'invalide'
      if (Number.parseInt(echeance, 36) <= maintenant) return 'expire'
      if (servis.has(sceau)) return 'deja_utilise'
      oublier(maintenant)
      servis.set(sceau, Number.parseInt(echeance, 36))
      return 'ok'
    },
    empreinte: (adresse) => createHmac('sha256', cle).update(`adresse|${adresse}`).digest('base64url').slice(0, 10),
  }
}

// --- Le journal d'audit : une ligne JSON par événement de sécurité (action tentée, confirmée, refusée ; clé
// refusée ; injection repérée), dans les journaux de la plateforme. Jamais d'adresse IP en clair, jamais le texte
// d'une requête : seulement ce qu'il faut pour comprendre ce qui s'est passé.
export type Evenement = { outil: string; issue: string; id?: string; client: string; adresse: string; quand: string }
export type Journal = (evenement: Evenement) => void

export const journalConsole: Journal = (evenement) => console.info(JSON.stringify({ journal: 'mcp-audit', ...evenement }))
