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
  // Les deux couleurs de l'époque : elles teintent la lumière, les portiques, l'air et les lueurs du ciel.
  accent: string
  second: string
  // Ce qui flotte dans l'air : nombre de grains, dérive (mètres par seconde), taille, scintillement de 0 à 1.
  air: { grains: number; derive: [number, number, number]; taille: number; scintille: number }
  // Le fichier du kit de décor, et les modèles à y prendre.
  decor: { fichier: string; modeles: Modele[] }
}

// Un modèle du kit. `recul` : à combien de mètres de la voie on le pose (les grands plus loin).
// `rayon` : la place qu'il prend au sol, en mètres autour de son centre (mesurée sur le modèle).
// `vol` : il flotte dans le ciel au lieu d'être posé au sol, et `nombre` dit combien on en fait flotter.
// `fichier` : il vient d'un autre fichier que le kit de son époque.
export type Modele = { nom: string; recul: number; rayon: number; vol?: boolean; nombre?: number; fichier?: string }

// Ce qui flotte dans le ciel des trois premières époques partage un même petit fichier.
const CIEL = '/models/decor-ciel.glb'

export const EPOQUES: Epoque[] = [
  {
    cle: 'archives',
    nom: 'Les archives et les laboratoires',
    debut: DEBUT,
    fin: 2014,
    fond: '#130f0a',
    // Ambre et vert d'eau : le papier, le laiton, la lueur des vieux écrans.
    accent: '#ffb347',
    second: '#7fd1c8',
    // Une poussière chaude, presque immobile, comme dans une réserve d'archives.
    air: { grains: 420, derive: [0.3, -0.05, 0], taille: 60, scintille: 0 },
    decor: {
      fichier: '/models/decor-passe.glb',
      modeles: [
        { nom: 'prop_rayonnage', recul: 7, rayon: 1.8 },
        { nom: 'prop_serveur', recul: 6.5, rayon: 1.1 },
        { nom: 'prop_paillasse', recul: 6, rayon: 1.2 },
        // Des feuillets et des fiches qui s'envolent des rayonnages.
        { nom: 'prop_feuillets', recul: 0, rayon: 0.6, vol: true, nombre: 14, fichier: CIEL },
      ],
    },
  },
  {
    cle: 'cosmos',
    nom: 'Le ciel que l’on apprend à écouter',
    debut: 2015,
    fin: 2025,
    fond: '#080b18',
    // Bleu et violet : la nuit des observatoires.
    accent: '#6ea8ff',
    second: '#b48cff',
    // Des étoiles proches, qui scintillent.
    air: { grains: 700, derive: [0, 0, 0], taille: 46, scintille: 1 },
    decor: {
      fichier: '/models/decor-passe.glb',
      modeles: [
        { nom: 'prop_radiotelescope', recul: 13, rayon: 4 },
        { nom: 'prop_coupole', recul: 12, rayon: 3 },
        { nom: 'prop_fusee', recul: 14, rayon: 2.2 },
        { nom: 'prop_satellite', recul: 0, rayon: 1.3, vol: true, nombre: 12, fichier: CIEL },
      ],
    },
  },
  {
    cle: 'reparation',
    nom: 'Les années où l’on répare',
    debut: 2026,
    fin: 2036,
    fond: '#08120c',
    // Vert et jaune : ce qui repousse, et le soleil qu'on apprend à capter.
    accent: '#7be08a',
    second: '#ffd166',
    // Des graines portées par le vent, qui descendent en biais.
    air: { grains: 480, derive: [1.1, -0.24, 0], taille: 70, scintille: 0.15 },
    decor: {
      fichier: '/models/decor-reparation.glb',
      modeles: [
        { nom: 'prop_eolienne', recul: 13, rayon: 3.3 },
        { nom: 'prop_atelier', recul: 6.5, rayon: 1.1 },
        { nom: 'prop_serre', recul: 8, rayon: 2.8 },
        { nom: 'prop_panneaux', recul: 8.5, rayon: 2.7 },
        { nom: 'prop_velo_cargo', recul: 6, rayon: 1.3 },
        { nom: 'prop_arbre_jeune', recul: 7, rayon: 0.9 },
        { nom: 'prop_montgolfiere', recul: 0, rayon: 0.9, vol: true, nombre: 12, fichier: CIEL },
      ],
    },
  },
  {
    cle: 'futur',
    nom: 'Le monde réparé',
    debut: 2037,
    fin: FIN,
    fond: '#170b14',
    // Rose et turquoise : une aube, et les lumières d'une ville apaisée.
    accent: '#ff7ab8',
    second: '#5ee6d8',
    // Des braises qui montent : les souvenirs qui s'en vont.
    air: { grains: 420, derive: [0.4, 0.38, 0], taille: 90, scintille: 0.45 },
    decor: {
      fichier: '/models/decor-futur.glb',
      modeles: [
        { nom: 'prop_grand_arbre', recul: 11, rayon: 3.8 },
        { nom: 'prop_stele', recul: 7, rayon: 1.3 },
        { nom: 'prop_tour_jardin', recul: 14, rayon: 2.6 },
        { nom: 'prop_banc', recul: 6.5, rayon: 1.3 },
        { nom: 'prop_nacelle', recul: 10, rayon: 2.8 },
        { nom: 'prop_lanterne', recul: 0, rayon: 0.5, vol: true, nombre: 26 },
      ],
    },
  },
]

// L'époque d'une année. Avant 2006 : la première ; après 2046 : la dernière.
export function epoqueDe(annee: number): Epoque {
  return EPOQUES.find((epoque) => annee <= epoque.fin + 0.5) ?? EPOQUES[EPOQUES.length - 1]
}
