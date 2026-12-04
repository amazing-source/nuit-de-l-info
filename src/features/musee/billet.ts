// Le billet du visiteur dépend de ce qu'il a saisi : même requête, même billet.
// Ce calcul est à part, sans rien du navigateur, pour que le serveur MCP donne le même numéro que le site.
export function numeroDeBillet(saisie: string) {
  let h = 2166136261
  for (const c of saisie || 'rien') {
    h ^= c.codePointAt(0)!
    h = Math.imul(h, 16777619)
  }
  return `2046-${(h >>> 0).toString(36).toUpperCase().padStart(5, '0').slice(-5)}`
}
