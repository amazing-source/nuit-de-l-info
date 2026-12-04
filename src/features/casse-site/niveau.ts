import type { Bonus, Brique, Genre } from './partie'

// Le niveau, c'est la page : on lit de l'extérieur ce que le musée affiche (sans rien y changer),
// et chaque mot, chaque bouton, chaque point de la frise devient une brique, là où il se trouve.

// Comment une brique est écrite dans la page : de quoi la redessiner à l'identique sur la toile.
export type Style = { police: string; couleur: string; espacement: string; fond: string; bord: string; rayon: number; alpha: number }

// `monte` : la distance entre le haut de la brique et la ligne de base de son texte.
// `groupe` : le bloc de la page d'où elle vient (la barre du haut, la station).
export type Mesure = { genre: Genre; texte: string; style: number; groupe: number; taille: number; monte: number; x: number; y: number; l: number; h: number }

export type Vue = { l: number; h: number }
export type Encre = { monte: number; descend: number; haut: number; bas: number }

// Ce que le navigateur sait faire et que les tests remplacent : le style d'un élément, le rectangle d'un bout de
// texte (`Range`), et l'encre réelle d'un mot (jusqu'où montent et descendent ses lettres).
export type Outils = {
  style: (el: Element) => CSSStyleDeclaration
  plage: () => Pick<Range, 'setStart' | 'setEnd' | 'getClientRects'>
  encre: (texte: string, police: string) => Encre
}

const HAUTEUR_MIN = 6
const BOITES = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'])
const BLANCS = ' \n\t\r'

// Le texte visible d'un bouton, sans ce qui n'est écrit que pour les lecteurs d'écran.
function libelle(el: Element): string {
  if (el.tagName !== 'BUTTON' && 'value' in el) return String(el.value || ('placeholder' in el ? el.placeholder : ''))
  let texte = ''
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3) texte += n.textContent ?? ''
    else if (n.nodeType === 1 && !(n as Element).classList.contains('sr-only')) texte += libelle(n as Element)
  }
  return texte
}

const enMajuscules = (texte: string, cs: CSSStyleDeclaration) => (cs.textTransform === 'uppercase' ? texte.toUpperCase() : texte)

// Un titre découpé lettre à lettre pour son animation reste un seul mot : deux bouts de texte qui se suivent
// sur la même ligne, dans la même police et sans blanc entre eux, n'en font qu'un.
function colle(a: Mesure, b: Mesure, styles: Style[]) {
  if (a.genre !== b.genre || a.genre === 'bouton' || a.genre === 'point') return false
  if (a.groupe !== b.groupe || a.taille !== b.taille || styles[a.style].police !== styles[b.style].police) return false
  const ecart = b.x - (a.x + a.l)
  return Math.abs(b.y + b.monte - (a.y + a.monte)) < 1 && ecart < a.taille * 0.1 && ecart > -a.taille * 0.3
}

// Le premier bout s'allonge du second ; sa ligne de base ne bouge pas.
function prolonger(a: Mesure, b: Mesure) {
  const haut = Math.min(a.y, b.y)
  a.monte += a.y - haut
  a.h = Math.max(a.y + a.h, b.y + b.h) - haut
  a.y = haut
  a.l = b.x + b.l - a.x
  a.texte += b.texte
}

export function mesurer(racines: Element[], vue: Vue, outils: Outils) {
  const mesures: Mesure[] = []
  const styles: Style[] = []
  const connus = new Map<Element, number>()
  const plage = outils.plage()
  let groupe = 0

  const styleDe = (el: Element, cs: CSSStyleDeclaration, alpha: number) => {
    let i = connus.get(el)
    if (i === undefined) {
      i = styles.length
      styles.push({
        police: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
        couleur: cs.color,
        espacement: cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
        fond: cs.backgroundColor,
        bord: cs.borderTopWidth === '0px' ? 'transparent' : cs.borderTopColor,
        rayon: Number.parseFloat(cs.borderTopLeftRadius) || 0,
        alpha,
      })
      connus.set(el, i)
    }
    return i
  }

  const ajouter = (m: Omit<Mesure, 'groupe'>) => {
    const dehors = m.y + m.h < 0 || m.y > vue.h || m.x + m.l < 0 || m.x > vue.l
    if (m.l < 3 || dehors) return
    // Un tiret ou un point n'a presque pas de hauteur : on lui en donne assez pour que la balle le touche.
    const manque = Math.max(0, HAUTEUR_MIN - m.h)
    const mesure = { ...m, groupe, y: m.y - manque / 2, h: m.h + manque, monte: m.monte + manque / 2 }
    const avant = mesures.at(-1)
    if (avant && colle(avant, mesure, styles)) prolonger(avant, mesure)
    else mesures.push(mesure)
  }

  // Un bouton est une seule brique ; un arrêt de la frise se réduit à son point.
  const boite = (el: Element, cs: CSSStyleDeclaration, alpha: number) => {
    const point = el.classList.contains('frise-arret') ? el.querySelector('.frise-point') : null
    const cible = point ?? el
    const r = cible.getBoundingClientRect()
    const style = styleDe(cible, point ? outils.style(point) : cs, alpha)
    const texte = point ? '' : enMajuscules(libelle(el).trim().split(/\s+/).join(' '), cs)
    ajouter({ genre: point ? 'point' : 'bouton', texte, style, taille: Number.parseFloat(cs.fontSize), monte: r.height / 2, x: r.left, y: r.top, l: r.width, h: r.height })
  }

  // Un texte est coupé en mots ; chaque mot est mesuré là où le navigateur l'a posé, puis réduit à son encre.
  const mots = (noeud: Node, el: Element, cs: CSSStyleDeclaration, alpha: number) => {
    const texte = noeud.textContent ?? ''
    const style = styleDe(el, cs, alpha)
    const genre: Genre = el.classList.contains('annee') ? 'date' : 'mot'
    let debut = -1
    for (let i = 0; i <= texte.length; i++) {
      const blanc = i === texte.length || BLANCS.includes(texte[i])
      if (!blanc && debut < 0) debut = i
      if (!blanc || debut < 0) continue
      plage.setStart(noeud, debut)
      plage.setEnd(noeud, i)
      const mot = enMajuscules(texte.slice(debut, i), cs)
      debut = -1
      const r = plage.getClientRects()[0]
      if (!r) continue
      const encre = outils.encre(mot, styles[style].police)
      const base = r.top + r.height * (encre.haut / (encre.haut + encre.bas || 1))
      ajouter({ genre, texte: mot, style, taille: Number.parseFloat(cs.fontSize), monte: encre.monte, x: r.left, y: base - encre.monte, l: r.width, h: encre.monte + encre.descend })
    }
  }

  const visiter = (el: Element, alpha: number) => {
    const cs = outils.style(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('sr-only')) return
    const a = alpha * Number(cs.opacity || 1)
    if (a < 0.05) return
    if (BOITES.has(el.tagName)) {
      boite(el, cs, a)
      return
    }
    // Un <details> replié garde son texte dans la page, mesurable mais invisible : seul son titre compte.
    const replie = el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 1 && (!replie || (n as Element).tagName === 'SUMMARY')) visiter(n as Element, a)
      else if (n.nodeType === 3 && !replie) mots(n, el, cs, a)
    }
  }

  for (const racine of racines) {
    visiter(racine, 1)
    groupe++
  }
  return { mesures, styles }
}

// L'état du cartel devant lequel on joue, lu sur la page : il change les règles.
export type EtatCartel = 'archive' | 'fragile' | 'ancre' | 'efface' | 'lieu'

export const REGLES: Record<EtatCartel, { mot: number; date: number; retour: number; conseil: string }> = {
  archive: { mot: 1, date: 5, retour: 9, conseil: 'Archive réelle\u00a0: ses mots reviennent tant que la date tient. Visez la date.' },
  fragile: { mot: 1, date: 4, retour: 6, conseil: 'Souvenir fragile\u00a0: il se reforme vite. Cassez sa date avant qu’il ne revienne.' },
  ancre: { mot: 2, date: 7, retour: 9, conseil: 'Souvenir ancré\u00a0: il résiste. Deux coups par mot, sept pour la date.' },
  efface: { mot: 1, date: 3, retour: 9, conseil: 'Souvenir effacé\u00a0: il n’en reste que la date. Achevez-la.' },
  lieu: { mot: 1, date: 6, retour: 9, conseil: 'Les mots reviennent tant que le plus gros tient. Visez-le.' },
}

export function etatDuCartel(doc: Pick<Document, 'querySelector'>): EtatCartel {
  const etat = doc.querySelector('main .etape .cartel')?.getAttribute('data-etat') ?? ''
  return etat in REGLES ? (etat as EtatCartel) : 'lieu'
}

// Ce que lâche un bouton quand il casse : ce qu'il faisait dans le musée.
export function bonusDe(texte: string, rang: number): Bonus {
  const t = texte.toLowerCase()
  if (t.includes('ancr')) return 'ancre'
  if (t.includes('pause') || t.includes('reprendre')) return 'ralenti'
  if (t.includes('examiner')) return 'eclats'
  return rang % 2 === 0 ? 'eclats' : 'ancre'
}

// La place laissée libre en bas de l'écran pour la raquette et la balle.
export const libre = (vue: Vue) => vue.h - Math.max(200, vue.h * 0.32)

// Le terrain de jeu ne dépasse pas cette largeur : sur un grand écran, la balle passerait son temps dans le vide.
export const LARGEUR_MAX = 920
const MARGE = 24

// Où va chaque bloc de la page (la barre du haut, la station) : son milieu, et de combien le réduire pour
// qu'il tienne dans le terrain. Un cartel calé à gauche de l'écran vient ainsi se placer au centre.
export function cadrages(mesures: Mesure[], largeur: number, echelle: number) {
  const bords: { gauche: number; droite: number }[] = []
  for (const m of mesures) {
    const b = (bords[m.groupe] ??= { gauche: m.x, droite: m.x + m.l })
    b.gauche = Math.min(b.gauche, m.x)
    b.droite = Math.max(b.droite, m.x + m.l)
  }
  return bords.map((b) => ({ milieu: (b.gauche + b.droite) / 2, echelle: Math.min(echelle, (largeur - 2 * MARGE) / (b.droite - b.gauche)) }))
}

// Transforme le relevé de la page en briques. La page « recule d'un pas » pour laisser la place de jouer :
// chaque bloc vient au centre du terrain, et si la page descend trop bas tout est réduit vers le haut de
// l'écran (jusqu'à moitié ; ce qui dépasse encore ne joue pas).
// Les briques sont placées dans le repère du terrain : `ox` est son décalage depuis le bord gauche de l'écran.
export function construire(mesures: Mesure[], vue: Vue, etat: EtatCartel) {
  const regle = REGLES[etat]
  // La pièce maîtresse : la date du cartel, sinon le mot écrit le plus gros.
  let date = mesures.findIndex((m) => m.genre === 'date')
  if (date < 0) {
    mesures.forEach((m, i) => {
      if (m.genre === 'mot' && (date < 0 || m.taille > mesures[date].taille)) date = i
    })
  }
  const fond = mesures.reduce((bas, m) => Math.max(bas, m.y + m.h), 1)
  const echelle = Math.max(0.5, Math.min(1, libre(vue) / fond))
  const largeur = Math.min(vue.l, LARGEUR_MAX)
  const cadres = cadrages(mesures, largeur, echelle)
  const pv = (genre: Genre) => (genre === 'date' ? regle.date : genre === 'bouton' ? 2 : genre === 'mot' ? regle.mot : 1)
  const briques: Brique[] = []
  mesures.forEach((m, i) => {
    let genre: Genre = m.genre === 'date' ? 'mot' : m.genre
    if (i === date) genre = 'date'
    const cadre = cadres[m.groupe]
    const y = m.y * cadre.echelle
    if (y + m.h * cadre.echelle > libre(vue) + 1 && genre !== 'date') return
    briques.push({
      genre,
      texte: m.texte,
      style: m.style,
      monte: m.monte,
      x: largeur / 2 + (m.x - cadre.milieu) * cadre.echelle,
      y,
      l: m.l * cadre.echelle,
      h: m.h * cadre.echelle,
      px: m.x,
      py: m.y,
      pl: m.l,
      ph: m.h,
      pv: pv(genre),
      pvMax: pv(genre),
      vivante: true,
      retour: 0,
      chute: 0,
      pop: 1,
      bonus: genre === 'bouton' ? bonusDe(m.texte, i) : null,
    })
  })
  return { briques, date: briques.findIndex((b) => b.genre === 'date'), largeur, ox: (vue.l - largeur) / 2, delaiRetour: regle.retour, conseil: regle.conseil }
}
