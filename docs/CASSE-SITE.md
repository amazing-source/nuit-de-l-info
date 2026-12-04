# Casse-site : comment y jouer

Défi Capgemini « Casse-site ». Équipe « 1 of 1's » (MIAGE de Nanterre), Nuit de l'Info 2026.

Notre réponse au défi est **« Casser cette page »** : un casse-briques immersif, qui se joue pendant la visite, à n'importe quelle station. La page que l'on regarde devient les briques, avec le musée en 3D derrière ; quand elle s'effondre, le musée se reconstruit et la visite reprend là où on l'avait laissée.

En bonus, **ANOMALIE 2046** : le jeu de Marie, de notre équipe, repris aux couleurs de Capgemini, où l'on casse la corruption pour rendre leurs mots aux cartels.

- **Casser cette page, en lien direct** : https://nuit-de-l-info-tau.vercel.app/?sansintro#casse-site
- **ANOMALIE 2046, en lien direct** : https://nuit-de-l-info-tau.vercel.app/?sansintro#anomalie-2046
- Dans les deux cas, cliquez sur « Entrer » à la fin du chargement, et le jeu s'ouvre.
- **Le site** : https://nuit-de-l-info-tau.vercel.app (aussi https://souvenirsdufutur.vercel.app)
- **Le code** : https://github.com/amazing-source/nuit-de-l-info, dossiers `src/features/casse-site/` et `src/features/anomalie/`

## Casser cette page : notre casse-briques immersif

### L'idée

Notre sujet national est un musée en 3D des réussites de l'Humanité, de 2006 à 2046. Dans ce musée, **un souvenir tient par sa date**.

Le casse-briques casse la page que vous êtes en train de regarder. Chaque mot, chaque bouton, chaque point de la frise du temps devient une brique, à sa vraie place et dans sa vraie police. Casser la page, c'est faire oublier le musée. La jauge du bas mesure la netteté de la page, comme celle d'un souvenir.

### Ouvrir le jeu

- Le bouton **« Casser cette page »**, en bas à droite, juste au-dessus de la porte de la Salle des jeux (sur téléphone, une simple balle ronde).
- La touche **B**, pendant la visite (sauf quand on écrit dans un champ ou qu'une fenêtre est ouverte).
- Le lien du **plan** du musée.
- Le lien direct ci-dessus.

On peut jouer devant n'importe quelle station du musée : les briques sont toujours la page de cette station.

### Les règles

- **Chaque mot est une brique.** Tant que la date tient, un mot cassé finit par revenir.
- **La date est la pièce maîtresse.** Elle encaisse plusieurs coups, et chaque coup rappelle des mots. À l'entrée du musée, c'est le plus gros mot, « Souvenirs », qui joue ce rôle.
- **Quand la date cède, toute la page s'effondre** en chaîne : l'image se fige, l'écran tremble, les lettres volent en éclats, un flash, un son. Puis « Le musée se souvient » : la page se reconstruit, et une carte de fin donne le verdict, le score, la plus longue série et le record.
- **Les boutons résistent** (deux coups) et lâchent un bonus qui vient de ce qu'ils faisaient dans le musée :
  - **ANCRE** (le bouton « Ancrer ») : l'ancre retient une balle qui tombe, une fois ;
  - **RALENTI** (le bouton « Pause ») : le temps ralentit six secondes ;
  - **ÉCLATS** (le bouton « Examiner ») : chaque balle se fend en trois ;
  - les autres boutons lâchent l'un ou l'autre.
- **Les séries** : des briques cassées coup sur coup, à moins de trois secondes d'écart. À partir d'une série de 3, l'oubli s'emballe et les balles traversent les mots au lieu de rebondir dessus.
- **Le cartel de la station change les règles** :

| Devant | Règle |
|---|---|
| une archive réelle | ses mots reviennent tant que la date tient ; la date encaisse 5 coups |
| un souvenir fragile | il se reforme vite ; sa date encaisse 4 coups |
| un souvenir ancré | il résiste : deux coups par mot, sept pour la date |
| un souvenir effacé | il n'en reste que la date, en 3 coups |
| l'entrée, ou un autre lieu | les mots reviennent tant que le plus gros tient ; il encaisse 6 coups |

### Les commandes

| Action | Clavier | Souris | Tactile |
|---|---|---|---|
| Déplacer la raquette | flèches | bouger la souris | glisser le doigt |
| Lancer la balle | Espace | clic | toucher |
| Pause | P | bouton « Pause » | bouton « Pause » |
| Quitter | Échap | bouton « Quitter » | bouton « Quitter » |

Le record reste dans le navigateur. Les sons sont synthétisés dans le navigateur et suivent le réglage « Son » du musée.

## En bonus : ANOMALIE 2046

### L'idée

C'est le casse-briques de Marie, de notre équipe (pull request #79), corrigé par Omar, repris dans le musée. En 2046, une anomalie corrompt les archives : quarante ans de découvertes deviennent illisibles. Le rail du temps traverse six étapes, de 2006 à 2046. Dans chacune, les cartels de vraies pièces du musée sont recouverts de briques de signal brouillé : **chaque brique cassée rend lisibles les mots qu'elle cachait**. C'est l'inverse de « Casser cette page » : là, on fait oublier le musée ; ici, on casse la corruption pour qu'il se souvienne.

La direction artistique reprend la palette de Capgemini (bleu nuit, bleu Capgemini, bleu vif, un vert acide pour ce qui est imaginé) et une typographie sans-serif nette. Aucun logo ni élément de marque.

### Ouvrir le jeu

- Le lien du **plan** du musée : « ANOMALIE 2046, cassez la corruption pour rendre leurs mots aux cartels ».
- Le lien direct ci-dessus.

### Les règles

- **Six étapes**, avec les noms du jeu de Marie : 2006–2010 « Les interfaces prennent vie », 2011–2015 « Cap sur Mars », 2016–2020 « Au-delà du visible », 2021–2026 « Décoder l'invisible », 2027–2035 « Apprendre ensemble », 2036–2046 « Réhabiter la Terre ». Chacune montre deux ou trois pièces du musée de la période, réelles jusqu'en 2026 et imaginées ensuite, toujours signalées « Réel » ou « Fiction ».
- **Chaque brique couvre quelques mots** d'un cartel. Un souvenir est libéré quand les quatre cinquièmes de ses briques sont cassés : la fin de son texte se répare d'elle-même.
- **Une étape finit** quand tous ses souvenirs sont libérés (5 points par seconde restante) ou quand son chrono, de 38 à 44 secondes, tombe à zéro.
- **Toutes les quatre briques, une capsule tombe**, dans l'ordre du jeu de Marie : multiballe, plateforme élargie, ralenti, sphère qui traverse (les trois derniers durent dix secondes).
- **Six fragments chargent le rappel temporel** (R) : toutes les sphères reviennent au-dessus du dispositif et repartent en éventail.
- Trois vies. Le score grimpe avec la série de briques cassées coup sur coup.
- **Le bilan** liste les archives retrouvées, chacune avec sa source, et celles restées corrompues.

### Les commandes

| Action | Clavier | Souris | Tactile |
|---|---|---|---|
| Déplacer le dispositif | flèches | bouger la souris | glisser le doigt |
| Lancer la sphère | Espace | clic | toucher |
| Pause | P | bouton « Pause » | bouton « Pause » |
| Rappel temporel | R | | |
| Quitter | Échap | bouton « Quitter » | bouton « Quitter » |

Les trois corrections d'Omar sont reprises : Espace lance toujours la sphère, même quand le bouton Pause a le focus, et la pause se fait avec P ; en quittant le jeu, le musée revient exactement comme on l'a laissé (pause, focus, adresse) ; la commande pour lancer le jeu en local est la bonne, ci-dessous. Les annonces (souvenir libéré, capsule attrapée, étape suivante) sont lues par les lecteurs d'écran, et le réglage « moins d'animations » fige le défilement des glyphes.

## Lancer le projet en local

```bash
git clone https://github.com/amazing-source/nuit-de-l-info.git
cd nuit-de-l-info
npm ci
npm run dev   # puis http://localhost:5173/#casse-site ou http://localhost:5173/#anomalie-2046
```

Les tests : `npx vitest run src/features/casse-site` (187 tests : la physique, les règles, le score, la lecture de la page, la session) et `npx vitest run src/features/anomalie` (49 tests : les étapes, les niveaux, les règles, le dessin, la session, l'affichage).
