import { create } from 'zustand'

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

// Ce que dit l'écran pendant qu'on attend : des messages de chargement, version Nuit de l'Info.
export const BLAGUES = [
  'Réveil de l’équipe : 3 sur 9.',
  'Réchauffage de la pizza froide…',
  'Négociation avec le jury…',
  'Recherche du sens du sujet… introuvable.',
  'Suppression des commentaires gênants…',
  'Il est 4 h. Tout va bien.',
]
