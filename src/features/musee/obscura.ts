// Ce que dit Obscura, l'IA de l'intro, et la forme d'une requête acceptée.
// À part, sans rien du navigateur : l'intro du site et le serveur MCP disent exactement la même chose.

// Ce que répond Obscura, ligne après ligne, avant la projection.
export const REPONSE = ['requête incomprise.', 'projection temporelle : + 20 ans.']

// La longueur maximale d'une requête : celle du champ de l'intro.
export const LONGUEUR_MAX = 80

// Une requête propre : sans espaces autour, et pas plus longue que le champ.
export const nettoyer = (texte: string) => texte.trim().slice(0, LONGUEUR_MAX)
