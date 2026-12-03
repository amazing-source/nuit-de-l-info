// Le contenu du musée. Ajouter une pièce = ajouter un objet ici : la page, le plan, la visite guidée
// et la galerie 3D la prennent en compte toutes seules.

export type Theme = 'vivant' | 'cosmos' | 'planete' | 'energie' | 'numerique' | 'insolite'

export const THEMES: Record<Theme, string> = {
  vivant: 'Vivant',
  cosmos: 'Cosmos',
  planete: 'Planète',
  energie: 'Énergie',
  numerique: 'Numérique',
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
  | 'gendbuntu'
  | 'softwareHeritage'
  | 'riemann'
  | 'philae'
  | 'artemis'
  | 'notreDame'
  | 'nuitInfo'
  | 'exosquelette'
  | 'plantnet'
  | 'piscine'

export type Source = { label: string; url: string }

// Un « fait divers » : un détail court et surprenant, affiché autour de la pièce quand on l'examine de près.
// `titre` : l'accroche, un chiffre ou deux ou trois mots. `source` : seulement s'il vient d'une autre page que la pièce.
// Pour une archive, chaque fait est réel et vérifiable. Pour un souvenir du futur, il est imaginé comme le reste.
export type Fait = { titre: string; texte: string; source?: Source }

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
  faits: Fait[]
}

// Archive : un fait réel (2006 → 2026), toujours avec sa source.
export type Archive = Base & { kind: 'archive'; source: Source }

// Souvenir du futur : imaginé (2027 → 2046), mais ancré sur un fait réel et sourcé de 2026.
export type Souvenir = Base & { kind: 'souvenir'; seed: { text: string; source: Source } }

export type Piece = Archive | Souvenir

export const PIECES: Piece[] = [
  {
    id: 'nuit-info',
    kind: 'archive',
    year: 2007,
    theme: 'numerique',
    famille: 'collectif',
    sculpture: 'nuitInfo',
    title: "La première Nuit de l'Info",
    cartel:
      "Une nuit de décembre, du coucher au lever du soleil, des étudiants de toute la France construisent un site web sur un sujet tenu secret jusqu'au dernier moment. La première a lieu en 2007 ; celle-ci est la vingtième.",
    story:
      "Personne n'y note personne : les enseignants ne surveillent pas, ils apportent le café. Les sujets viennent d'associations : la pollution des plages en 2020, le climat en 2023, l'océan en 2024, l'école face aux géants du numérique en 2025. Vous visitez en ce moment une réponse au sujet de 2026.",
    who: "Des enseignants bénévoles, puis des milliers d'étudiants chaque année",
    source: { label: "La Nuit de l'Info", url: 'https://www.nuitdelinfo.com' },
    faits: [
      { titre: '16 h 39 → 8 h 01', texte: "La nuit commence au coucher du soleil et finit à son lever. En 2026 : du jeudi 3 décembre, 16 h 39, au vendredi 4, 8 h 01." },
      { titre: 'Sujet secret', texte: "Personne ne le connaît avant le début de la nuit. Impossible de prendre de l'avance." },
      {
        titre: 'Plus de 6 000',
        texte: "En 2024, plus de 6 000 étudiants y ont participé, répartis en 756 équipes.",
        source: { label: 'Race for Water', url: 'https://www.raceforwater.org/en/news/nuit-de-l-info-under-the-sign-of-the-ocean/' },
      },
      { titre: 'Ce musée', texte: "Il a été construit pendant la vingtième nuit, par neuf étudiants de Nanterre. Vous êtes dedans." },
    ],
  },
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
    faits: [
      { titre: '−18 °C', texte: "C'est la température de la chambre forte. Si le froid tombait en panne, le sol gelé de l'île garderait les graines intactes pendant des années." },
      { titre: '1 300 km', texte: "C'est la distance qui sépare la réserve du pôle Nord. La ville voisine, Longyearbyen, a l'aéroport de ligne le plus au nord du monde." },
      { titre: 'Boîtes scellées', texte: "Chaque pays reste propriétaire de ses graines. Personne d'autre n'a le droit d'ouvrir ses boîtes, pas même la Norvège." },
      { titre: 'Bons voisins', texte: "Les caisses de la Corée du Nord y sont rangées à côté de celles de la Corée du Sud et des États-Unis." },
    ],
  },
  {
    id: 'gendbuntu',
    kind: 'archive',
    year: 2008,
    theme: 'numerique',
    famille: 'equipe',
    sculpture: 'gendbuntu',
    title: 'Les gendarmes passent à Linux',
    cartel:
      "En 2008, la Gendarmerie nationale décide de quitter Windows pour sa propre version d'Ubuntu, un système libre. Plus de 70 000 ordinateurs suivront.",
    story:
      "Tout avait commencé par petits pas : la suite bureautique libre dès 2005, puis le navigateur et la messagerie. Quand il a fallu changer de système, les gendarmes connaissaient déjà leurs logiciels. Depuis, les ordinateurs sont achetés sans système d'exploitation, et l'argent des licences reste dans les casernes.",
    who: 'La Gendarmerie nationale et ses informaticiens',
    source: { label: 'Wikipédia, GendBuntu', url: 'https://fr.wikipedia.org/wiki/GendBuntu' },
    faits: [
      { titre: '73 000 postes', texte: "Ils sont répartis sur 4 300 sites, de la brigade de village à la direction générale." },
      { titre: "2 millions d'euros", texte: "C'est ce que la gendarmerie a cessé de payer en licences, chaque année." },
      { titre: 'Livrés nus', texte: "Depuis 2008, neuf ordinateurs sur dix arrivent sans système d'exploitation : on y installe le sien." },
      { titre: 'GendBuntu', texte: "Le nom dit tout : « Gend » pour gendarmerie, « Buntu » pour Ubuntu." },
    ],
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
    faits: [
      { titre: 'Une histoire de yaourt', texte: "En 2007, des fabricants de ferments laitiers avaient vu que les bactéries du yaourt gardaient en mémoire les virus qui les attaquaient. C'était le même mécanisme." },
      { titre: 'Vingt lettres', texte: "Pour viser un gène, il suffit d'écrire un guide de vingt lettres d'ADN. C'est ce qui rend l'outil si simple à utiliser." },
      { titre: 'Juvisy-sur-Orge', texte: "Emmanuelle Charpentier y est née. Elle a étudié à Paris, puis a cherché en Autriche, en Suède et en Allemagne." },
      { titre: 'Deux femmes', texte: "En 2020, c'est la première fois qu'un prix Nobel de science est partagé par deux femmes, sans aucun homme." },
    ],
  },
  {
    id: 'plantnet',
    kind: 'archive',
    year: 2013,
    theme: 'vivant',
    famille: 'collectif',
    sculpture: 'plantnet',
    title: 'Une photo, et la plante a un nom',
    cartel:
      "En 2013, quatre instituts de recherche français et un réseau de botanistes amateurs lancent Pl@ntNet : on photographie une fleur, l'application propose son nom.",
    story:
      "Chaque photo envoyée aide à reconnaître la suivante, et sert aux chercheurs qui suivent la flore sauvage. Le projet avait commencé en 2009. Dix ans plus tard, l'application avait été téléchargée dix millions de fois, dans plus de 180 pays.",
    who: 'Cirad, Inria, Inrae, IRD et le réseau Tela Botanica',
    source: { label: 'Wikipédia, Pl@ntNet', url: 'https://en.wikipedia.org/wiki/Pl@ntNet' },
    faits: [
      { titre: '77 000 espèces', texte: "C'est le nombre de plantes que l'application sait reconnaître." },
      { titre: 'Un milliard de photos', texte: "Les utilisateurs en ont envoyé plus d'un milliard. Chacune rend la suivante plus facile à identifier." },
      { titre: 'Science participative', texte: "Les observations des promeneurs servent aux chercheurs : n'importe qui devient un peu botaniste." },
      { titre: 'Prix Inria 2020', texte: "L'Académie des sciences a récompensé l'équipe pour ce travail." },
    ],
  },
  {
    id: 'philae',
    kind: 'archive',
    year: 2014,
    theme: 'cosmos',
    famille: 'equipe',
    sculpture: 'philae',
    title: 'On se pose sur une comète',
    cartel:
      "Le 12 novembre 2014, après dix ans de voyage, le petit robot Philae se pose sur une comète. C'est la première fois qu'une machine humaine en touche une.",
    story:
      "Il a rebondi deux fois avant de s'immobiliser de travers, à l'ombre d'une falaise. Ses batteries ont tenu assez longtemps pour qu'il envoie ses mesures. Le CNES, l'agence spatiale française, avait fourni ses batteries, sa radio, plusieurs de ses instruments et son centre de navigation.",
    who: "Agence spatiale européenne, avec le CNES et l'agence spatiale allemande",
    source: { label: 'Wikipédia, Philae', url: 'https://en.wikipedia.org/wiki/Philae_(spacecraft)' },
    faits: [
      { titre: '3 907 jours', texte: "C'est la durée du voyage, depuis le décollage du 2 mars 2004." },
      { titre: '38 cm par seconde', texte: "C'est la vitesse de son premier rebond, qui l'a renvoyé à un kilomètre de haut. Un peu plus vite, et il quittait la comète pour toujours." },
      { titre: '0,3 gramme', texte: "C'est la charge de poudre de chacun des harpons qui devaient l'ancrer au sol." },
      { titre: 'Retrouvé', texte: "Le 2 septembre 2016, la sonde Rosetta l'a enfin photographié : couché sur le flanc, dans une crevasse sombre." },
    ],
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
    faits: [
      { titre: '0,2 seconde', texte: "C'est la durée du signal. Transformé en son, il fait un petit « ouip » qui monte dans l'aigu." },
      { titre: 'Trois soleils', texte: "En une fraction de seconde, la collision a changé en ondes l'équivalent de trois fois la masse du Soleil." },
      { titre: '7 millièmes de seconde', texte: "L'onde a touché le détecteur de Louisiane, puis celui de l'État de Washington, 3 000 kilomètres plus loin, sept millisecondes après." },
      { titre: '4 kilomètres', texte: "C'est la longueur de chaque bras du détecteur, où un laser fait des allers-retours entre deux miroirs." },
    ],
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
    faits: [
      { titre: 'Sakai', texte: "La bactérie porte le nom de la ville japonaise où on l'a trouvée, dans la boue d'une usine de recyclage : Ideonella sakaiensis." },
      { titre: '250 échantillons', texte: "Il a fallu fouiller 250 prélèvements de boue, de terre et d'eau usée pour en trouver une seule." },
      { titre: 'Six semaines', texte: "C'est le temps qu'il lui faut pour digérer un film de plastique fin, à 30 °C." },
      { titre: "Moins d'un siècle", texte: "Le plastique des bouteilles n'existe que depuis les années 1940. La bactérie a appris à s'en nourrir en quelques dizaines d'années." },
    ],
  },
  {
    id: 'software-heritage',
    kind: 'archive',
    year: 2016,
    theme: 'numerique',
    famille: 'collectif',
    sculpture: 'softwareHeritage',
    title: "La bibliothèque d'Alexandrie du code",
    cartel:
      "Le 30 juin 2016, l'institut français Inria ouvre Software Heritage : une archive qui collecte et conserve tout le code source public de l'Humanité.",
    story:
      "Un logiciel disparaît vite : un site ferme, un disque casse, et des années de travail s'effacent. L'archive les recopie sans relâche, avec tout leur historique. En 2017, l'UNESCO s'y associe : le code source est un patrimoine, comme les livres.",
    who: 'Roberto Di Cosmo, Stefano Zacchiroli et Inria',
    source: { label: 'Wikipédia, Software Heritage', url: 'https://en.wikipedia.org/wiki/Software_Heritage' },
    faits: [
      { titre: '9 milliards de fichiers', texte: "En octobre 2020, l'archive gardait déjà plus de 9,1 milliards de fichiers différents, venus de 143 millions de projets." },
      { titre: 'Un sauvetage', texte: "Quand un hébergeur a annoncé qu'il allait supprimer 250 000 dépôts de code, l'archive les a recopiés à temps." },
      { titre: "Au siège de l'UNESCO", texte: "C'est là, à Paris, que l'archive a été ouverte au public en juin 2018." },
      { titre: 'Ce musée aussi', texte: "Son code est public : il a sa place dans l'archive, comme tous les autres." },
    ],
  },
  {
    id: 'piscine',
    kind: 'archive',
    year: 2017,
    theme: 'energie',
    famille: 'lepine',
    sculpture: 'piscine',
    title: 'La piscine chauffée par des dessins animés',
    cartel:
      "À Paris, depuis 2017, des serveurs informatiques installés au sous-sol de la piscine de la Butte-aux-Cailles chauffent une partie de l'eau des bassins.",
    story:
      "Un ordinateur change presque toute son électricité en chaleur, qu'il faut d'habitude évacuer à grands frais. Ici, on la récupère : les serveurs calculent les images de films d'animation, et les nageurs en profitent. La même idée chauffe aujourd'hui des logements et des bureaux.",
    who: 'La jeune entreprise Stimergy et la Ville de Paris',
    source: {
      label: 'DatacenterDynamics',
      url: 'https://www.datacenterdynamics.com/en/news/stimergys-edge-platform-used-to-heat-french-public-pool/',
    },
    faits: [
      { titre: 'Un cinquième', texte: "C'est la part des besoins de chauffage de la piscine que couvrent les serveurs." },
      { titre: "Dans un bain d'huile", texte: "Les serveurs y sont plongés tout entiers : c'est elle qui emporte leur chaleur vers l'eau des bassins." },
      {
        titre: '28 °C',
        texte: "C'est la température de l'eau, dehors comme dedans, en toute saison.",
        source: { label: 'Ville de Paris', url: 'https://www.paris.fr/pages/un-bassin-nordique-pour-nager-en-toutes-saisons-3583/' },
      },
      { titre: 'Chaleur perdue', texte: "On l'appelle la chaleur fatale : celle qu'une machine produit de toute façon. Autant qu'elle serve." },
    ],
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
    faits: [
      { titre: 'Un journal à New York', texte: "La netteté de ce télescope géant permettrait de lire un journal à New York depuis la terrasse d'un café parisien." },
      { titre: 'Pōwehi', texte: "Des linguistes hawaïens ont donné ce nom au trou noir : « source sombre et ornée d'une création sans fin »." },
      { titre: 'Orange par choix', texte: "L'image est faite d'ondes radio, invisibles à l'œil. La couleur orange a été choisie pour la montrer." },
      { titre: 'Le nôtre aussi', texte: "En 2022, la même équipe a photographié le trou noir qui se trouve au centre de notre propre galaxie." },
    ],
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
    faits: [
      { titre: 'Linux sur Mars', texte: "Son ordinateur de bord tourne sous Linux, avec un processeur de téléphone et un logiciel de vol publié en source ouverte." },
      { titre: 'Seul aux commandes', texte: "Un ordre met plusieurs minutes à venir de la Terre. L'hélicoptère pilote donc chaque vol tout seul." },
      { titre: 'Wright Brothers Field', texte: "C'est le nom que la NASA a donné à son terrain de décollage, en souvenir des frères Wright." },
      { titre: 'Une pale abîmée', texte: "En janvier 2024, un atterrissage a endommagé son rotor. Il s'est arrêté là, après presque trois ans de vols." },
    ],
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
    faits: [
      { titre: 'Noël 2021', texte: "Il a décollé de Kourou, en Guyane, le 25 décembre. Le tir d'Ariane a été si précis que le télescope a gardé du carburant pour une vingtaine d'années au lieu de dix." },
      { titre: "48 grammes d'or", texte: "C'est tout l'or qu'il a fallu pour couvrir ses dix-huit miroirs : le poids d'une balle de golf." },
      { titre: '−233 °C', texte: "C'est la température du télescope, du côté qui reste toujours à l'ombre." },
      { titre: '344 gestes', texte: "Son déploiement comptait 344 mécanismes dont aucun n'avait le droit de rater. Tous ont marché." },
    ],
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
    faits: [
      { titre: 'Trois terrains de football', texte: "C'est la taille du bâtiment qu'il faut pour loger les lasers et les faire converger sur la capsule." },
      { titre: 'Moins vite qu’un éclair', texte: "La réaction dure moins d'un milliardième de seconde." },
      {
        titre: '22 minutes',
        texte: "En février 2025, à Cadarache, la machine française WEST a gardé un plasma allumé 1 337 secondes. C'est une autre voie vers la fusion, et un record du monde de durée.",
        source: { label: 'CEA', url: 'https://www.cea.fr/english/Pages/News/nuclear-fusion-west-beats-the-world-record-for-plasma-duration.aspx' },
      },
    ],
  },
  {
    id: 'notre-dame',
    kind: 'archive',
    year: 2024,
    theme: 'insolite',
    famille: 'hasard',
    sculpture: 'notreDame',
    title: 'Notre-Dame, sauvée par un nuage de points',
    cartel:
      "Le 15 avril 2019, Notre-Dame de Paris brûle. En décembre 2024, elle rouvre. Pour la rebâtir à l'identique, il fallait savoir exactement comment elle était.",
    story:
      "Un historien de l'art, Andrew Tallon, l'avait mesurée au laser des années plus tôt, par curiosité de chercheur : plus d'un milliard de points, relevés depuis cinquante endroits. Il est mort en 2018, sans savoir à quoi servirait son travail. Charpentiers et tailleurs de pierre ont fait le reste, à la main.",
    who: "Andrew Tallon, puis des centaines d'artisans",
    source: { label: 'Wikipédia, Andrew Tallon', url: 'https://en.wikipedia.org/wiki/Andrew_Tallon' },
    faits: [
      { titre: 'Un milliard de points', texte: "Chacun est une mesure au laser : une distance, à quelques millimètres près." },
      { titre: '19 h 50', texte: "C'est l'heure à laquelle la flèche est tombée, le soir de l'incendie." },
      { titre: 'Cinq ans', texte: "Du 15 avril 2019 au 7 décembre 2024 : la durée du chantier, jour de la réouverture compris." },
      { titre: 'Un hasard heureux', texte: "Le relevé n'avait pas été fait pour reconstruire, mais pour comprendre comment les bâtisseurs du Moyen Âge travaillaient." },
    ],
  },
  {
    id: 'exosquelette',
    kind: 'archive',
    year: 2024,
    theme: 'vivant',
    famille: 'equipe',
    sculpture: 'exosquelette',
    title: 'La flamme portée debout',
    cartel:
      "Le 23 juillet 2024, Kevin Piette, paraplégique depuis onze ans, porte la flamme olympique en marchant, grâce à un exosquelette conçu à Paris.",
    story:
      "L'appareil tient l'équilibre tout seul : pas de béquilles, les mains restent libres pour porter la flamme. Il vient d'une entreprise née à Paris en 2012. Ce jour-là, ce n'est pas un exploit sportif que l'on regarde. C'est un homme qui marche.",
    who: "Kevin Piette et l'entreprise Wandercraft",
    source: { label: 'The Robot Report', url: 'https://www.therobotreport.com/wandercraft-exoskeleton-used-olympic-torch-relay/' },
    faits: [
      { titre: "Pilote d'essai", texte: "C'est le métier de Kevin Piette : il teste les exosquelettes avant tout le monde." },
      {
        titre: '12 moteurs',
        texte: "Le modèle des hôpitaux en compte douze, et pèse 68 kilos. Il se porte lui-même : la personne ne sent pas ce poids.",
        source: { label: 'Wikipédia, Wandercraft', url: 'https://fr.wikipedia.org/wiki/Wandercraft' },
      },
      { titre: 'Un prototype', texte: "L'exosquelette de ce jour-là n'était pas encore en vente : c'était la version pensée pour la vie de tous les jours." },
      { titre: 'Février 2024', texte: "Quelques mois plus tôt, le modèle des centres de rééducation avait été autorisé aux États-Unis." },
    ],
  },
  {
    id: 'riemann',
    kind: 'archive',
    year: 2026,
    theme: 'numerique',
    famille: 'savants',
    sculpture: 'riemann',
    title: 'La machine démontre, les humains relisent',
    cartel:
      "Le 20 novembre 2026, Levent Alpöge publie une démonstration de l'hypothèse de Riemann, une énigme de 1859, écrite avec l'aide d'une intelligence artificielle. Le lendemain, des vérificateurs indépendants confirment que chaque étape est juste.",
    story:
      "Elle tient en 17 millions de lignes d'un langage que l'ordinateur contrôle pas à pas. Chaque étape est vérifiée, mais aucun humain ne l'a encore comprise en entier. Les mathématiciens ont commencé à la relire, et le prix promis pour ce problème n'est pas encore attribué. C'est peut-être cela, la nouveauté : savoir qu'une chose est vraie avant de savoir pourquoi.",
    who: 'Levent Alpöge, une intelligence artificielle, et la communauté Lean qui a tout vérifié',
    source: { label: 'Communauté Lean, 21 novembre 2026', url: 'https://leanprover-community.github.io/blog/posts/riemann-hypothesis/' },
    faits: [
      { titre: '167 ans', texte: "Bernhard Riemann a posé la question en 1859. Elle parle de la façon dont les nombres premiers se répartissent." },
      { titre: '17 millions de lignes', texte: "Aucun humain ne peut lire une preuve pareille. Des dizaines de personnes l'ont pourtant recompilée chez elles, avec le même résultat." },
      { titre: 'Plusieurs juges', texte: "La preuve a été contrôlée par des programmes différents, écrits dans des langages différents, pour qu'une erreur de l'un ne passe pas inaperçue." },
      {
        titre: 'Navier-Stokes',
        texte: "En septembre 2026, une autre équipe a annoncé une avancée sur une autre grande énigme, celle des équations des fluides. Celle-là est encore contestée.",
        source: { label: 'Wikipédia', url: 'https://en.wikipedia.org/wiki/Navier%E2%80%93Stokes_existence_and_smoothness' },
      },
    ],
  },
  {
    id: 'artemis',
    kind: 'archive',
    year: 2026,
    theme: 'cosmos',
    famille: 'equipe',
    sculpture: 'artemis',
    title: 'Des humains refont le tour de la Lune',
    cartel:
      "Le 6 avril 2026, quatre astronautes passent derrière la Lune. Personne n'était jamais allé aussi loin de la Terre : plus de 400 000 kilomètres.",
    story:
      "Reid Wiseman, Victor Glover, Christina Koch et Jeremy Hansen sont partis le 1er avril et revenus dix jours plus tard. C'est le premier voyage habité au-delà de l'orbite terrestre depuis 1972. Ils n'ont pas aluni : ils ont vérifié que le vaisseau était prêt pour celles et ceux qui le feront.",
    who: 'NASA et Agence spatiale canadienne, avec un module de service européen',
    source: {
      label: 'NASA',
      url: 'https://www.nasa.gov/news-release/nasas-artemis-ii-crew-eclipses-record-for-farthest-human-spaceflight/',
    },
    faits: [
      { titre: '406 771 km', texte: "C'est la distance atteinte : environ 6 600 kilomètres de plus que le record d'Apollo 13, qui tenait depuis 1970." },
      { titre: '54 ans', texte: "C'est le temps écoulé depuis le dernier voyage humain vers la Lune, en décembre 1972." },
      { titre: 'Un moteur européen', texte: "Le module qui propulse le vaisseau et fournit l'air, l'eau et l'électricité est construit en Europe." },
      { titre: 'Sans se poser', texte: "Le vaisseau a contourné la Lune et la gravité l'a ramené vers la Terre, sans qu'il ait besoin de freiner." },
    ],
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
    faits: [
      { titre: 'Le 8 juin', texte: "La date n'a pas été choisie au hasard : c'est la Journée mondiale de l'océan." },
      { titre: 'Des mois sans personne à bord', texte: "Je revois ces drones de surface, grands comme des kayaks, guidés depuis la terre." },
      { titre: 'La dernière zone blanche', texte: "Elle était au sud du Pacifique. On l'a remplie un matin, sous les applaudissements." },
    ],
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
    faits: [
      { titre: 'Quatre vis', texte: "Je me souviens qu'elles étaient apparentes, et toutes pareilles. Un seul tournevis suffisait." },
      { titre: 'Des plans libres', texte: "N'importe qui pouvait les copier, et tout le monde l'a fait : c'est ce qui a tout changé." },
      { titre: 'Cent ans', texte: "La garantie tenait sur une ligne. Les enfants héritaient du grille-pain avec la maison." },
    ],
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
    faits: [
      { titre: 'Le bouton', texte: "Ce sont d'anciens mineurs qui ont appuyé dessus. Je me souviens de leurs mains, pas de leurs noms." },
      { titre: 'Le silence', texte: "Il a duré une minute entière, puis la fête a commencé." },
      { titre: 'Les terrils', texte: "On y a posé des panneaux solaires. De loin, ils brillaient comme des lacs." },
    ],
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
    faits: [
      { titre: '1987', texte: "Le traité qui a sauvé le ciel est le premier que tous les pays du monde, sans exception, ont ratifié." },
      { titre: 'Cinquante ans', texte: "Ceux qui l'ont signé savaient qu'ils ne verraient pas tous le résultat. Ils l'ont fait quand même." },
      { titre: 'Un fil orange', texte: "Dans mon souvenir, le trou du ciel est recousu, comme un vêtement auquel on tient." },
    ],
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
    faits: [
      { titre: 'Une prise de sang', texte: "C'était devenu un examen banal, comme on surveille sa tension." },
      { titre: "La salle d'attente", texte: "Une vieille dame y racontait son enfance sans chercher ses mots. Personne ne s'en étonnait." },
      { titre: 'Le dernier souvenir', texte: "C'est celui que j'ai rapporté en dernier, et celui qui s'efface le plus vite." },
    ],
  },
]
