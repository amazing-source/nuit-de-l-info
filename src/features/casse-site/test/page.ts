import { vi } from 'vitest'
import type { Outils } from '../niveau'

// Une fausse page pour les tests du casse-site : des éléments, des textes, des styles et des rectangles,
// sans navigateur. Chaque caractère d'un texte fait 10 px de large et sa ligne 20 px de haut.
const STYLE = {
  display: 'block',
  visibility: 'visible',
  opacity: '1',
  fontStyle: 'normal',
  fontWeight: '400',
  fontSize: '16px',
  fontFamily: 'serif',
  color: 'white',
  letterSpacing: 'normal',
  backgroundColor: 'transparent',
  borderTopWidth: '0px',
  borderTopColor: 'grey',
  borderTopLeftRadius: '0px',
  textTransform: 'none',
}

type Boite = { left: number; top: number; width: number; height: number }
export type FauxTexte = { nodeType: 3; textContent: string; x: number; y: number; invisible: boolean }
export type FauxElement = {
  nodeType: 1
  tagName: string
  className: string
  classList: { contains: (classe: string) => boolean }
  childNodes: (FauxElement | FauxTexte)[]
  style: typeof STYLE
  open: boolean
  getBoundingClientRect: () => Boite
  querySelector: (selecteur: string) => FauxElement | null
  getAttribute: (nom: string) => string | null
}

type Options = { classes?: string; style?: Partial<typeof STYLE>; boite?: Boite; open?: boolean; attributs?: Record<string, string>; champ?: { value: string; placeholder: string } }

export const texte = (contenu: string, x = 0, y = 0, invisible = false): FauxTexte => ({ nodeType: 3, textContent: contenu, x, y, invisible })

export function element(tagName: string, options: Options = {}, enfants: (FauxElement | FauxTexte)[] = []): FauxElement {
  const classes = (options.classes ?? '').split(' ')
  const el: FauxElement = {
    nodeType: 1,
    tagName,
    className: options.classes ?? '',
    classList: { contains: (classe) => classes.includes(classe) },
    childNodes: enfants,
    style: { ...STYLE, ...options.style },
    open: options.open ?? false,
    getBoundingClientRect: () => options.boite ?? { left: 0, top: 0, width: 0, height: 0 },
    // Seuls les sélecteurs d'une classe (« .frise-point ») servent ici.
    querySelector: (selecteur) => trouver(el, selecteur.slice(1)),
    getAttribute: (nom) => options.attributs?.[nom] ?? null,
  }
  return Object.assign(el, options.champ ?? {})
}

function trouver(racine: FauxElement, classe: string): FauxElement | null {
  for (const enfant of racine.childNodes) {
    if (enfant.nodeType !== 1) continue
    if (enfant.classList.contains(classe)) return enfant
    const dedans = trouver(enfant, classe)
    if (dedans) return dedans
  }
  return null
}

export const commeElement = (el: FauxElement) => el as unknown as Element

// L'encre d'un mot : 12 px au-dessus de la ligne de base, 4 en dessous ; un tiret n'a presque pas de hauteur.
export const outils = (): Outils => {
  let noeud: FauxTexte = texte('')
  let debut = 0
  let fin = 0
  return {
    style: (el) => (el as unknown as FauxElement).style as unknown as CSSStyleDeclaration,
    plage: () => ({
      setStart: (n: Node, d: number) => {
        noeud = n as unknown as FauxTexte
        debut = d
      },
      setEnd: (_n: Node, f: number) => {
        fin = f
      },
      getClientRects: () =>
        (noeud.invisible ? [] : [{ left: noeud.x + debut * 10, top: noeud.y, width: (fin - debut) * 10, height: 20 }]) as unknown as DOMRectList,
    }),
    encre: (mot) => (mot === '—' ? { monte: 1, descend: 0, haut: 15, bas: 5 } : { monte: 12, descend: 4, haut: 15, bas: 5 }),
  }
}

// Un faux contexte de dessin : il accepte tout, et note chaque appel (« fillText », « arc »…) avec ses arguments.
export function fauxContexte() {
  const appels: unknown[][] = []
  const cible: Record<string, unknown> = {
    measureText: (mot: string) => ({ width: mot.length * 10, actualBoundingBoxAscent: 12, actualBoundingBoxDescent: 4, fontBoundingBoxAscent: 15, fontBoundingBoxDescent: 5 }),
  }
  const ctx = new Proxy(cible, {
    get(objet, cle: string) {
      if (cle in objet) return objet[cle]
      return (...args: unknown[]) => {
        appels.push([cle, ...args])
      }
    },
    set(objet, cle: string, valeur) {
      objet[cle] = valeur
      return true
    },
  })
  const fois = (methode: string) => appels.filter((appel) => appel[0] === methode).length
  const textes = () => appels.filter((appel) => appel[0] === 'fillText').map((appel) => appel[1])
  return { ctx: ctx as unknown as CanvasRenderingContext2D, appels, fois, textes }
}

// La page du musée devant une station, réduite à l'essentiel : la barre (un arrêt de frise, un bouton)
// et un cartel (une étiquette, la date, une phrase, un bouton).
export function fauxMusee(etat = 'archive') {
  const header = element('HEADER', {}, [
    element('BUTTON', { classes: 'frise-arret', boite: { left: 100, top: 20, width: 30, height: 30 } }, [
      element('SPAN', { classes: 'frise-point', boite: { left: 110, top: 30, width: 10, height: 10 }, style: { backgroundColor: 'white', borderTopWidth: '2px' } }),
    ]),
    element('BUTTON', { boite: { left: 800, top: 20, width: 80, height: 40 }, style: { borderTopWidth: '1px', borderTopLeftRadius: '999px' } }, [texte('Pause')]),
  ])
  const cartel = element('ARTICLE', { classes: 'cartel', attributs: { 'data-etat': etat } }, [
    element('P', { classes: 'etiquette', style: { textTransform: 'uppercase', letterSpacing: '2px' } }, [texte('Archive, réel', 60, 100)]),
    element('SPAN', { classes: 'annee', style: { fontSize: '120px' } }, [texte('2014', 60, 130)]),
    element('P', {}, [texte('On se pose sur une comète', 60, 200)]),
    element('BUTTON', { boite: { left: 60, top: 240, width: 220, height: 40 } }, [texte('Ancrer ce souvenir')]),
  ])
  const etape = element('DIV', { classes: 'etape' }, [cartel])
  return { header, etape, cartel }
}

// Un faux navigateur complet pour la séance : fenêtre, document, images à venir, boîte de dialogue et toile.
// Vide le cache des modules, comme `fauxNavigateur` : le module testé est à charger après.
export function fausseSeance(options: { etat?: string; reducedMotion?: boolean; hash?: string; vide?: boolean } = {}) {
  vi.resetModules()
  const musee = fauxMusee(options.etat)
  const ecoutes = new Map<string, (event: unknown) => void>()
  const ecouter = (type: string, action: (event: unknown) => void) => void ecoutes.set(type, action)
  const oublier = (type: string) => void ecoutes.delete(type)
  const classes = new Set<string>()
  const images: ((t: number) => void)[] = []
  const location = { search: '', pathname: '/', hash: options.hash ?? '' }
  const { ctx, appels, fois, textes } = fauxContexte()
  vi.stubGlobal('window', {
    location,
    innerWidth: 1000,
    innerHeight: 800,
    devicePixelRatio: 1,
    matchMedia: (requete: string) => ({ matches: requete.includes('prefers-reduced-motion') && (options.reducedMotion ?? false) }),
    addEventListener: ecouter,
    removeEventListener: oublier,
    history: {
      replaceState: () => {
        location.hash = ''
      },
    },
  })
  vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8 })
  vi.stubGlobal('document', {
    hidden: false,
    documentElement: { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) } },
    querySelectorAll: () => (options.vide ? [] : [musee.header, musee.etape]),
    querySelector: (selecteur: string) => (selecteur.endsWith('.cartel') ? musee.cartel : musee.etape),
    createRange: outils().plage,
    addEventListener: ecouter,
    removeEventListener: oublier,
  })
  vi.stubGlobal('getComputedStyle', (el: FauxElement) => el.style)
  vi.stubGlobal('requestAnimationFrame', (image: (t: number) => void) => images.push(image))
  vi.stubGlobal('cancelAnimationFrame', () => {
    images.length = 0
  })
  const dialog = {
    open: false,
    showModal() {
      this.open = true
    },
    close() {
      this.open = false
    },
    classList: { add: (c: string) => classes.add(c) },
  }
  const toile = { width: 0, height: 0, focus: vi.fn(), getContext: () => ctx, addEventListener: ecouter, removeEventListener: oublier }
  return {
    musee,
    ecoutes,
    classes,
    images,
    location,
    appels,
    fois,
    textes,
    dialog: dialog as unknown as HTMLDialogElement,
    toile: toile as unknown as HTMLCanvasElement,
    // Fait passer une image : la boucle du jeu avance de `ms` millisecondes.
    image: (t: number) => images.shift()?.(t),
  }
}
