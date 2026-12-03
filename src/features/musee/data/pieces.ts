// Le contenu du musée. Ajouter une pièce = ajouter un objet ici : la page, le plan, la visite guidée
// et la galerie 3D la prennent en compte toutes seules.

export type Theme = 'vivant' | 'cosmos' | 'planete' | 'energie' | 'insolite'

export const THEMES: Record<Theme, string> = {
  vivant: 'Vivant',
  cosmos: 'Cosmos',
  planete: 'Planète',
  energie: 'Énergie',
  insolite: 'Insolite',
}

// D'où vient une réussite : les cinq familles que cite le sujet de la Nuit de l'Info 2026
// (« savants un peu fous, inventeurs aux concours Lépine, collectifs passionnés, équipes engagées, hasards heureux »).
export type Famille = 'savants' | 'lepine' | 'collectif' | 'equipe' | 'hasard'

export const FAMILLES: Record<Famille, string> = {
  savants: 'Savants un peu fous',
  lepine: 'Concours Lépine',
  collectif: 'Collectif passionné',
  equipe: 'Équipe engagée',
  hasard: 'Hasard heureux',
}

// Une sculpture par pièce, définie dans ../scene/sculptures.tsx.
export type SculptureKey =
  | 'graines'
  | 'helice'
  | 'ondes'
  | 'plastique'
  | 'trouNoir'
  | 'ingenuity'
  | 'webb'
  | 'fusion'
  | 'relief'
  | 'grillePain'
  | 'eoliennes'
  | 'ozone'
  | 'neurones'

export type Source = { label: string; url: string }

type Base = {
  id: string
  year: number
  title: string
  theme: Theme
  famille: Famille
  // Le cartel : deux phrases, lisibles en dix secondes.
  cartel: string
  story: string
  who: string
  sculpture: SculptureKey
}

// Archive : un fait réel (2006 → 2026), toujours avec sa source.
export type Archive = Base & { kind: 'archive'; source: Source }

// Souvenir du futur : imaginé (2027 → 2046), mais ancré sur un fait réel et sourcé de 2026.
export type Souvenir = Base & { kind: 'souvenir'; seed: { text: string; source: Source } }

export type Piece = Archive | Souvenir

export const PIECES: Piece[] = [
  {
    id: 'semences',
    kind: 'archive',
    year: 2008,
    theme: 'planete',
    famille: 'equipe',
    sculpture: 'graines',
    title: 'La réserve mondiale de semences',
    cartel:
      "Sous le permafrost d'une île arctique, une chambre forte garde les graines du monde entier. Une assurance-vie pour l'agriculture, ouverte le 26 février 2008.",
    story:
      "Creusée à plus de 100 mètres dans une montagne du Svalbard, elle conserve plus de 1,4 million d'échantillons, déposés par presque tous les pays. En 2015, elle a servi pour la première fois : des graines en sont sorties pour reconstituer la banque d'Alep, perdue pendant la guerre en Syrie.",
    who: 'Norvège, Crop Trust et NordGen',
    source: { label: 'Crop Trust', url: 'https://www.croptrust.org/work/svalbard-global-seed-vault/' },
  },
  {
    id: 'crispr',
    kind: 'archive',
    year: 2012,
    theme: 'vivant',
    famille: 'savants',
    sculpture: 'helice',
    title: 'Les ciseaux du vivant',
    cartel:
      "Deux chercheuses montrent qu'une défense de bactérie peut couper l'ADN à l'endroit exact que l'on choisit. Corriger un gène devient précis, rapide et bon marché.",
    story:
      "Emmanuelle Charpentier et Jennifer Doudna publient CRISPR-Cas9 en juin 2012. Huit ans plus tard, elles reçoivent le prix Nobel de chimie. En 2023, le premier traitement fondé sur leur découverte est autorisé : il soigne la drépanocytose, une maladie héréditaire du sang.",
    who: 'Emmanuelle Charpentier, Jennifer Doudna et leurs équipes',
    source: { label: 'Prix Nobel de chimie 2020', url: 'https://www.nobelprize.org/prizes/chemistry/2020/press-release/' },
  },
  {
    id: 'ondes',
    kind: 'archive',
    year: 2015,
    theme: 'cosmos',
    famille: 'savants',
    sculpture: 'ondes',
    title: "On entend enfin l'Univers",
    cartel:
      "Le 14 septembre 2015, deux détecteurs captent une vibration de l'espace-temps : l'écho de deux trous noirs qui ont fusionné il y a 1,3 milliard d'années.",
    story:
      "Einstein avait prédit ces ondes gravitationnelles en 1916, sans croire qu'on les mesurerait un jour. Il a fallu un siècle, et des instruments capables de sentir une variation des centaines de fois plus petite qu'un proton. Depuis, l'Humanité ne regarde plus seulement le ciel : elle l'écoute.",
    who: 'Collaborations LIGO et Virgo, plus de 1 000 scientifiques',
    source: { label: 'LIGO', url: 'https://www.ligo.caltech.edu/news/ligo20160211' },
  },
  {
    id: 'plastique',
    kind: 'archive',
    year: 2016,
    title: 'La bactérie qui mange le plastique',
    theme: 'vivant',
    famille: 'hasard',
    cartel:
      "En 2016, des chercheurs japonais isolent, près d'une usine de recyclage, une bactérie qui se nourrit du plastique des bouteilles. Deux ans plus tard, en l'étudiant, une autre équipe rend son enzyme plus efficace… par accident.",
    story:
      "Ideonella sakaiensis découpe le PET avec deux enzymes, là où une bouteille met des siècles à disparaître. En 2020, à Clermont-Ferrand et à Toulouse, une enzyme cousine décompose 90 % d'une bouteille en dix heures, et la matière obtenue sert à en refaire une neuve. Le hasard a ouvert la voie, les ingénieurs ont suivi.",
    who: 'Institut de technologie de Kyoto et université Keio, puis Portsmouth, NREL, Carbios et Toulouse',
    sculpture: 'plastique',
    source: { label: 'Science, 2016', url: 'https://doi.org/10.1126/science.aad6359' },
  },
  {
    id: 'trou-noir',
    kind: 'archive',
    year: 2019,
    theme: 'cosmos',
    famille: 'collectif',
    sculpture: 'trouNoir',
    title: "La première image d'un trou noir",
    cartel:
      "Huit radiotélescopes, du pôle Sud à l'Espagne, synchronisés pour n'en former qu'un seul, grand comme la Terre. Le 10 avril 2019, ils montrent l'ombre du trou noir M87*.",
    story:
      "Il se trouve à 55 millions d'années-lumière et pèse 6,5 milliards de fois le Soleil. Les données étaient si lourdes qu'elles ont voyagé en avion, sur des disques durs. Plus de 200 chercheurs ont travaillé deux ans pour en tirer cet anneau de lumière.",
    who: 'Collaboration Event Horizon Telescope',
    source: { label: 'ESO et Event Horizon Telescope', url: 'https://www.eso.org/public/news/eso1907/' },
  },
  {
    id: 'ingenuity',
    kind: 'archive',
    year: 2021,
    title: "Le premier vol sur une autre planète",
    theme: 'cosmos',
    famille: 'savants',
    cartel:
      "Le 19 avril 2021, un hélicoptère de 1,8 kilo décolle du sol de Mars. Il tient 39 secondes en l'air, à 3 mètres : le premier vol motorisé hors de la Terre.",
    story:
      "L'air de Mars est cent fois plus fin que le nôtre : ses pales tournent cinq fois plus vite que celles d'un hélicoptère terrestre. Sous son panneau solaire, Ingenuity emporte un morceau de toile de l'avion des frères Wright. Prévu pour cinq vols, il en fera 72.",
    who: 'NASA, Jet Propulsion Laboratory. Maquette 3D : NASA',
    sculpture: 'ingenuity',
    source: {
      label: 'NASA',
      url: 'https://www.nasa.gov/news-release/nasas-ingenuity-mars-helicopter-succeeds-in-historic-first-flight/',
    },
  },
  {
    id: 'webb',
    kind: 'archive',
    year: 2022,
    title: "Le télescope qui regarde l'aube de l'Univers",
    theme: 'cosmos',
    famille: 'equipe',
    cartel:
      "Le 12 juillet 2022, le télescope James Webb livre ses premières images : des galaxies telles qu'elles étaient il y a plus de 13 milliards d'années.",
    story:
      "Son miroir de 6,5 mètres, fait de 18 hexagones plaqués or, a voyagé plié dans une fusée Ariane 5, puis s'est déployé seul à 1,5 million de kilomètres de la Terre. À l'abri d'un pare-soleil grand comme un court de tennis, il capte la chaleur d'astres trop lointains pour nos yeux.",
    who: 'NASA, ESA et Agence spatiale canadienne. Maquette 3D : NASA',
    sculpture: 'webb',
    source: {
      label: 'NASA',
      url: 'https://www.nasa.gov/news-release/nasa-reveals-webb-telescopes-first-images-of-unseen-universe/',
    },
  },
  {
    id: 'fusion',
    kind: 'archive',
    year: 2022,
    theme: 'energie',
    famille: 'savants',
    sculpture: 'fusion',
    title: "La fusion rend plus qu'elle ne reçoit",
    cartel:
      "Le 5 décembre 2022, en Californie, 192 lasers compriment une bille d'hydrogène de la taille d'un grain de poivre. Pour la première fois, la fusion libère plus d'énergie que les lasers n'en ont apporté.",
    story:
      "2,05 mégajoules envoyés, 3,15 récupérés : le principe qui fait briller le Soleil fonctionne en laboratoire. On est encore loin d'une centrale. Mais la question n'est plus « est-ce possible ? ». C'est « quand ? ».",
    who: 'National Ignition Facility, laboratoire Lawrence Livermore',
    source: {
      label: 'Lawrence Livermore National Laboratory',
      url: 'https://www.llnl.gov/article/49306/lawrence-livermore-national-laboratory-achieves-fusion-ignition',
    },
  },
  {
    id: 'abysses',
    kind: 'souvenir',
    year: 2029,
    theme: 'planete',
    famille: 'collectif',
    sculpture: 'relief',
    title: 'Le dernier coin inconnu de la Terre',
    cartel:
      "Le 8 juin 2029, la carte du fond des océans est enfin complète. Jusque-là, on connaissait mieux la surface de Mars que nos propres abysses.",
    story:
      "Je me souviens des drones de surface, grands comme des kayaks, qui sillonnaient l'océan pendant des mois sans équipage. Et de la dernière zone blanche, au sud du Pacifique, remplie un matin sous les applaudissements. La carte a servi tout de suite : câbles, tsunamis, courants, aires protégées.",
    who: 'Des océanographes, des armateurs et des milliers de pêcheurs volontaires',
    seed: {
      text: "Le projet Seabed 2030 a déjà cartographié 28,7 % des fonds marins (avril 2026), contre 6 % en 2017.",
      source: {
        label: 'Seabed 2030',
        url: 'https://seabed2030.org/2026/04/20/global-seabed-mapping-reaches-new-milestone-as-five-million-square-kilometres-added-in-a-year/',
      },
    },
  },
  {
    id: 'grille-pain',
    kind: 'souvenir',
    year: 2033,
    theme: 'insolite',
    famille: 'lepine',
    sculpture: 'grillePain',
    title: "Le grille-pain qu'on se transmet",
    cartel:
      "Médaille d'or du concours Lépine 2033 : un grille-pain garanti cent ans, que n'importe qui répare avec un tournevis. Il devient l'objet le plus copié de la décennie.",
    story:
      "Son inventrice, une retraitée de Roubaix, en avait assez de jeter le sien tous les trois ans. Ses plans étaient libres : en cinq ans, les bouilloires, les téléphones et les vélos ont suivi. On a cessé de dire « c'est cassé ». On a dit « c'est à réparer ».",
    who: 'Une inventrice du dimanche et 40 000 bricoleurs',
    seed: {
      text: "Dans l'Union européenne, un droit à la réparation s'applique depuis juillet 2026, et la France affiche un indice de réparabilité depuis 2021.",
      source: {
        label: 'Commission européenne, directive (UE) 2024/1799',
        url: 'https://commission.europa.eu/law/law-topic/consumer-protection-law/directive-repair-goods_en',
      },
    },
  },
  {
    id: 'charbon',
    kind: 'souvenir',
    year: 2036,
    theme: 'energie',
    famille: 'equipe',
    sculpture: 'eoliennes',
    title: "L'Europe éteint sa dernière centrale à charbon",
    cartel:
      "Un soir de mars 2036, en Silésie, la dernière chaudière à charbon du continent s'arrête. Ce sont d'anciens mineurs qui appuient sur le bouton.",
    story:
      "Je me souviens surtout du silence, puis de la fête. La centrale est devenue un musée, elle aussi. Autour, les terrils portent des panneaux solaires, et le vent fait le reste. Personne n'a eu froid cet hiver-là.",
    who: 'Des régions minières qui ont choisi leur reconversion',
    seed: {
      text: "Le Royaume-Uni, berceau du charbon, a fermé sa dernière centrale en 2024. En 2025, dans l'Union européenne, l'éolien et le solaire ont produit plus d'électricité que toutes les énergies fossiles réunies, pour la première fois.",
      source: { label: 'Ember, European Electricity Review 2026', url: 'https://ember-energy.org/latest-insights/european-electricity-review-2026/' },
    },
  },
  {
    id: 'ozone',
    kind: 'souvenir',
    year: 2040,
    theme: 'planete',
    famille: 'equipe',
    sculpture: 'ozone',
    title: 'Le ciel est réparé',
    cartel:
      "En 2040, les mesures le confirment : au-dessus de presque toute la planète, la couche d'ozone a retrouvé son épaisseur de 1980.",
    story:
      "C'est le souvenir que je préfère, parce qu'il a commencé bien avant nous. En 1987, tous les pays ont signé le même traité pour bannir les gaz qui trouaient le ciel. Il a fallu plus de cinquante ans de patience. La preuve qu'une promesse mondiale peut être tenue.",
    who: 'Tous les États du monde, sans exception',
    seed: {
      text: "D'après l'évaluation scientifique de 2026 menée pour l'ONU, la couche d'ozone guérit : retour à l'état de 1980 vers 2040 sur l'essentiel du globe, et dans les années 2060 au-dessus de l'Antarctique.",
      source: { label: "Secrétariat de l'ozone (ONU)", url: 'https://ozone.unep.org/science/assessment/sap' },
    },
  },
  {
    id: 'memoire',
    kind: 'souvenir',
    year: 2046,
    theme: 'vivant',
    famille: 'collectif',
    sculpture: 'neurones',
    title: 'On ne perd plus la mémoire',
    cartel:
      "En 2046, la maladie d'Alzheimer se repère par une prise de sang, des années avant les premiers oublis. Et on sait l'arrêter.",
    story:
      "C'est le dernier souvenir que j'ai rapporté, et celui qui s'efface le plus vite. Une salle d'attente. Une vieille dame qui raconte son enfance sans chercher ses mots, et sa petite-fille qui ne s'en étonne même pas. J'aurais voulu rester plus longtemps.",
    who: 'Trente ans de recherche publique et des millions de volontaires',
    seed: {
      text: "Depuis 2023, un premier traitement ralentit le déclin d'environ un quart chez des malades au stade précoce, et un test sanguin d'aide au diagnostic a été autorisé aux États-Unis en 2025.",
      source: {
        label: 'FDA',
        url: 'https://www.fda.gov/news-events/press-announcements/fda-clears-first-blood-test-used-diagnosing-alzheimers-disease',
      },
    },
  },
]
