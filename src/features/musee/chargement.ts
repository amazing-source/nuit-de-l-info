import { create } from 'zustand'
import { gesteFait, noterGeste, sonBloc, sonEntrer, sonPret } from './sfx'
import { useVisit } from './state'

// Le vrai chargement du site : d'abord le code de la scène 3D (un fichier à part), puis les modèles,
// le décodeur et les textures que three.js télécharge. La scène écrit ici où elle en est ;
// l'écran de chargement (ui/Chargement.tsx) le lit sans avoir à charger three.js lui-même.

type Avance = { code: boolean; charges: number; total: number; fini: boolean }

type Etat = Avance & {
  codeCharge: () => void
  progres: (charges: number, total: number) => void
  terminer: () => void
}

export const useChargement = create<Etat>((set) => ({
  code: false,
  charges: 0,
  total: 0,
  fini: false,
  codeCharge: () => set({ code: true }),
  progres: (charges, total) => set({ charges, total }),
  terminer: () => set({ fini: true }),
}))

// L'écran reste au moins ce temps (sinon il clignote) et au plus celui-ci (un fichier bloqué ne doit pas tout bloquer).
export const DUREE_MIN = 1600
export const DUREE_MAX = 14000

// L'avancement affiché, de 0 à 1. Tant que le code de la scène n'est pas arrivé, on avance doucement avec le temps,
// sans dépasser 30 %. Ensuite, les fichiers comptent pour le reste, sans dépasser 95 % avant la fin réelle.
export function avancement({ code, charges, total, fini }: Avance, ecouleMs: number) {
  if (fini) return 1
  const patience = Math.min(0.3, ecouleMs / 6000)
  if (!code) return patience
  const fichiers = total > 0 ? Math.min(1, charges / total) : 0
  return Math.max(patience, 0.33 + 0.62 * fichiers)
}

// Vrai quand on peut quitter l'écran de chargement.
export const pret = (etat: Avance, ecouleMs: number) => (etat.fini && ecouleMs >= DUREE_MIN) || ecouleMs >= DUREE_MAX

// L'année affichée par le petit wagon : de 2006 à 2046, au rythme du chargement.
export const anneeDe = (avance: number) => Math.round(2006 + 40 * Math.min(1, Math.max(0, avance)))

// La barre : un bloc par année, de 2006 à 2046. Combien sont allumés pour un avancement donné.
export const BLOCS = 40
export const blocsAllumes = (avance: number) => Math.floor(Math.min(1, Math.max(0, avance)) * BLOCS + 1e-9)

// Ce que l'écran dit du vrai chargement, sous le pourcentage : ce qui est en train d'arriver.
export function etape({ code, charges, total, fini }: Avance) {
  if (fini) return 'Mise en place de la scène…'
  if (!code) return 'Code de la scène 3D…'
  return total > 0 ? `Modèles et textures : ${Math.min(charges, total)} / ${total}` : 'Modèles et textures…'
}

// Le son n'est permis qu'après un geste du visiteur (le navigateur l'exige), et si le réglage « Son » est activé.
const sonPermis = () => gesteFait() && useVisit.getState().son

// Ce que fait l'écran à chaque image : l'avancement affiché rattrape le vrai chargement, la barre se peint
// (une variable CSS sur `racine`, sans repasser par React), chaque bloc qui s'allume fait un bip, et quand tout
// est prêt on le signale. `sansAnimation` : pas d'adoucissement. Renvoie de quoi tout arrêter.
export function suivreChargement(
  racine: () => { style: Pick<CSSStyleDeclaration, 'setProperty'> } | null,
  surPourcent: (pourcent: number) => void,
  surPret: () => void,
  sansAnimation = false,
) {
  const debut = performance.now()
  let avant = debut
  let valeur = 0
  let blocs = 0
  let dernierBip = -Infinity
  let image = 0
  const pas = () => {
    const maintenant = performance.now()
    const etat = useChargement.getState()
    const complet = pret(etat, maintenant - debut)
    const cible = complet ? 1 : avancement(etat, maintenant - debut)
    // Adouci selon le temps écoulé, pas selon le nombre d'images : pareil sur une machine lente.
    const k = sansAnimation ? 1 : 1 - Math.exp(-Math.min(0.25, (maintenant - avant) / 1000) * 6)
    avant = maintenant
    valeur += (cible - valeur) * k
    const arrive = complet && valeur > 0.995
    if (arrive) valeur = 1
    racine()?.style.setProperty('--avance', valeur.toFixed(4))
    surPourcent(Math.round(valeur * 100))
    const allumes = blocsAllumes(valeur)
    // Un bip par bloc, mais jamais plus d'un tous les 45 ms : une barre qui bondit ne doit pas grésiller.
    if (allumes !== blocs && maintenant - dernierBip >= 45) {
      blocs = allumes
      dernierBip = maintenant
      if (sonPermis()) sonBloc(allumes, BLOCS)
    }
    if (arrive) {
      if (sonPermis()) sonPret()
      surPret()
      return
    }
    image = requestAnimationFrame(pas)
  }
  image = requestAnimationFrame(pas)
  return () => cancelAnimationFrame(image)
}

// Les messages d'attente changent à intervalle régulier. Renvoie de quoi arrêter.
export function tourner(suivant: () => void, intervalle = 1700) {
  const id = setInterval(suivant, intervalle)
  return () => clearInterval(id)
}

// Franchir la porte : le clic sur « Entrer » est le premier geste du visiteur, celui qui débloque le son.
// `avecSon` à false coupe le réglage « Son » avant d'entrer. `onFin` est appelé après le fondu de l'écran.
export function franchir(avecSon: boolean, onFin: () => void, fondu = 650) {
  noterGeste()
  const visite = useVisit.getState()
  if (visite.son !== avecSon) visite.toggleSon()
  if (avecSon) sonEntrer()
  return setTimeout(onFin, fondu)
}

// Quand tout est prêt, n'importe quelle touche fait entrer, sauf celles qui servent à se déplacer dans la page
// et sauf si un bouton a le focus (il réagit déjà de lui-même). Renvoie de quoi arrêter l'écoute.
const NEUTRES = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'CapsLock'])
export function ecouterTouche(entrer: () => void) {
  const onKey = (event: KeyboardEvent) => {
    if (NEUTRES.has(event.key) || event.ctrlKey || event.metaKey || event.altKey) return
    if ((event.target as { tagName?: string } | null)?.tagName === 'BUTTON') return
    event.preventDefault()
    entrer()
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}

// Ce que dit l'écran pendant qu'on attend : des messages de chargement, version Nuit de l'Info.
export const BLAGUES = [
  'Réveil de l’équipe : 3 sur 9.',
  'Réchauffage de la pizza froide…',
  'Négociation avec le jury…',
  'Recherche du sens du sujet… introuvable.',
  'Suppression des commentaires gênants…',
  'Il est 4 h. Tout va bien.',
]
