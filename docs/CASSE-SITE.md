# Casse-site : comment y jouer

Défi Capgemini « Casse-site ». Équipe « 1 of 1's » (MIAGE de Nanterre), Nuit de l'Info 2026.

- **Le jeu, en lien direct** : https://nuit-de-l-info-tau.vercel.app/?sansintro#casse-site. Cliquez sur « Entrer » à la fin du chargement, et le jeu s'ouvre.
- **Le site** : https://nuit-de-l-info-tau.vercel.app (aussi https://souvenirsdufutur.vercel.app)
- **Le code** : https://github.com/amazing-source/nuit-de-l-info, dossier `src/features/casse-site/`

## L'idée

Notre sujet national est un musée en 3D des réussites de l'Humanité, de 2006 à 2046. Dans ce musée, **un souvenir tient par sa date**.

Le casse-briques casse la page que vous êtes en train de regarder. Chaque mot, chaque bouton, chaque point de la frise du temps devient une brique, à sa vraie place et dans sa vraie police. Casser la page, c'est faire oublier le musée. La jauge du bas mesure la netteté de la page, comme celle d'un souvenir.

## Ouvrir le jeu

- Le bouton **« Casser cette page »**, en bas à droite, juste au-dessus de la porte de la Salle des jeux (sur téléphone, une simple balle ronde).
- La touche **B**, pendant la visite (sauf quand on écrit dans un champ ou qu'une fenêtre est ouverte).
- Le lien du **plan** du musée.
- Le lien direct ci-dessus.

On peut jouer devant n'importe quelle station du musée : les briques sont toujours la page de cette station.

## Les règles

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

## Les commandes

| Action | Clavier | Souris | Tactile |
|---|---|---|---|
| Déplacer la raquette | flèches | bouger la souris | glisser le doigt |
| Lancer la balle | Espace | clic | toucher |
| Pause | P | bouton « Pause » | bouton « Pause » |
| Quitter | Échap | bouton « Quitter » | bouton « Quitter » |

Le record reste dans le navigateur. Les sons sont synthétisés dans le navigateur et suivent le réglage « Son » du musée.

## Lancer le projet en local

```bash
git clone https://github.com/amazing-source/nuit-de-l-info.git
cd nuit-de-l-info
npm ci
npm run dev   # puis http://localhost:5173/#casse-site
```

Les tests du jeu : `npx vitest run src/features/casse-site` (187 tests : la physique, les règles, le score, la lecture de la page, la session).
