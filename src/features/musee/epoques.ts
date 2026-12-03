import { DEBUT, FIN } from './data/stops'

// Les quatre époques du musée. Chacune a son ambiance : la teinte de l'obscurité, ce qui flotte dans l'air,
// et le décor posé de part et d'autre de la voie (un kit de modèles fait dans Blender).
// Ce fichier ne contient que des données : la scène 3D et le son les lisent.

export type CleEpoque = 'archives' | 'cosmos' | 'reparation' | 'futur'

export type Epoque = {
  cle: CleEpoque
  nom: string
  // Première et dernière année de l'époque, incluses.
  debut: number
  fin: number
  // La teinte du fond et du brouillard : toujours très sombre, mais jamais la même.
  fond: string
  // Ce qui flotte dans l'air : couleur, nombre de grains, dérive (mètres par seconde), taille, scintillement de 0 à 1.
  air: { couleur: string; grains: number; derive: [number, number, number]; taille: number; scintille: number }
  // Le fichier du kit de décor, et les modèles à y prendre.
  decor: { fichier: string; modeles: string[] }
}

export const EPOQUES: Epoque[] = [
  {
    cle: 'archives',
    nom: 'Les archives et les laboratoires',
    debut: DEBUT,
    fin: 2014,
    fond: '#110f0d',
    // Une poussière chaude, presque immobile, comme dans une réserve d'archives.
    air: { couleur: '#f2e3c4', grains: 420, derive: [0.3, -0.05, 0], taille: 60, scintille: 0 },
    decor: { fichier: '/models/decor-passe.glb', modeles: ['prop_rayonnage', 'prop_serveur', 'prop_paillasse'] },
  },
  {
    cle: 'cosmos',
    nom: 'Le ciel que l’on apprend à écouter',
    debut: 2015,
    fin: 2025,
    fond: '#090b14',
    // Des étoiles proches, bleutées, qui scintillent.
    air: { couleur: '#bcd4ff', grains: 700, derive: [0, 0, 0], taille: 46, scintille: 1 },
    decor: { fichier: '/models/decor-passe.glb', modeles: ['prop_radiotelescope', 'prop_coupole', 'prop_fusee'] },
  },
  {
    cle: 'reparation',
    nom: 'Les années où l’on répare',
    debut: 2026,
    fin: 2036,
    fond: '#0a100d',
    // Des graines portées par le vent, qui descendent en biais.
    air: { couleur: '#cfe8b8', grains: 480, derive: [1.1, -0.24, 0], taille: 70, scintille: 0.15 },
    decor: {
      fichier: '/models/decor-reparation.glb',
      modeles: ['prop_eolienne', 'prop_atelier', 'prop_serre', 'prop_panneaux', 'prop_velo_cargo', 'prop_arbre_jeune'],
    },
  },
  {
    cle: 'futur',
    nom: 'Le monde réparé',
    debut: 2037,
    fin: FIN,
    fond: '#150d11',
    // Des lanternes lointaines qui montent : les souvenirs qui s'en vont.
    air: { couleur: '#ff8a4c', grains: 420, derive: [0.4, 0.38, 0], taille: 90, scintille: 0.45 },
    decor: {
      fichier: '/models/decor-futur.glb',
      modeles: ['prop_grand_arbre', 'prop_stele', 'prop_tour_jardin', 'prop_banc', 'prop_nacelle', 'prop_lanterne'],
    },
  },
]

// L'époque d'une année. Avant 2006 : la première ; après 2046 : la dernière.
export function epoqueDe(annee: number): Epoque {
  return EPOQUES.find((epoque) => annee <= epoque.fin + 0.5) ?? EPOQUES[EPOQUES.length - 1]
}
