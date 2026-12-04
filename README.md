# Souvenirs du futur

**Le musée des réussites de l'Humanité, de 2006 à 2046.** Équipe « 1 of 1's » (MIAGE de Nanterre), La Nuit de l'Info 2026.

**Le site : https://souvenirsdufutur.tech** (aussi https://nuit-de-l-info-tau.vercel.app et https://souvenirsdufutur.vercel.app)

Une main tape n'importe quoi dans le prompt d'Obscura, une IA un peu obscure, et l'on se retrouve projeté vingt ans plus loin : en 2046, dans un musée en 3D qui se visite à bord d'une embarcation sur rails. Nous revenons de ce futur, et nos souvenirs s'effacent déjà.

## Ce que nous avons construit

- **Une visite sur rails.** On traverse quarante ans de station en station, aux flèches du clavier, à la souris, au doigt, ou directement par la frise du haut de l'écran.
- **Des archives réelles, toutes sourcées (2006 → 2026)**, et **des souvenirs imaginés (2027 → 2046)**, chacun ancré sur un fait réel de 2026 avec sa source. Le musée dit toujours lequel est lequel.
- **Des souvenirs qui s'effacent.** Dans l'aile du futur, un souvenir que personne n'« ancre » se brouille puis disparaît. Chaque ancrage compte dans une mémoire collective, partagée entre les visiteurs.
- **Chaque pièce s'examine de près** (un clic sur la pièce, ou la touche E) : la caméra tourne autour d'elle, et ses faits arrivent comme des cartes à collectionner, avec un gros plan en pixel art et le style de leur époque.
- **Quatre époques, quatre ambiances**, chacune avec ses couleurs, son décor, sa typographie et ce qui flotte dans son ciel.
- **Tout est fait maison** : les modèles 3D sont des scripts Blender, les bruitages sont synthétisés dans le navigateur (chaque année a sa note), la musique est dans le domaine public.
- **Accessible et sobre** : tout le contenu est dans la page (la 3D est décorative), une version texte existe (`?texte`), la pause arrête tout, et un mode sobre s'active seul sur les petites machines (`?tier=low` pour le voir).

## Où trouver chaque défi

Tous les défis sont dans le même site ou dans ce dépôt. Les liens directs passent l'intro (`?sansintro`) : il reste à cliquer « Entrer » sur l'écran de chargement, le clic qui autorise le son.

| Défi | Où le trouver | Lien direct | Code et preuves |
|---|---|---|---|
| **Sujet national** : le musée des réussites de l'Humanité | toute la visite, de 2006 à 2046 | [le musée](https://nuit-de-l-info-tau.vercel.app) | `src/features/musee/` |
| **All in sur l'expérience utilisateur** (CGI) | la porte « Salle des jeux », en bas à droite. Obscura, la croupière, fait signe d'elle-même quand la visite accroche (trois clics à côté, un bouton martelé, un souvenir effacé). Elle distribue dix cartes d'accessibilité (Cartel géant, Contraste royal, Salle calme, Audioguide…) sur une table de casino en 3D : chaque carte gardée change tout le musée, et un ticket de caisse les rapporte sur un autre appareil | [la salle des jeux](https://nuit-de-l-info-tau.vercel.app/?sansintro&salle) | [docs/CGI.md](docs/CGI.md) (le guide du jury), `src/features/cgi/` |
| **Casse-site** (Capgemini) | **« Casser cette page »**, notre casse-briques immersif, qui se joue pendant la visite : à n'importe quelle station, le bouton « Casser cette page » ou la touche B change la page en briques, chaque mot, bouton et point de la frise à sa vraie place, avec le musée en 3D derrière. Quand la date du cartel cède, la page s'effondre, puis le musée se reconstruit et la visite reprend. En bonus, ANOMALIE 2046 (lien du plan) : le jeu de Marie, de notre équipe, repris aux couleurs de Capgemini | [casser la page](https://nuit-de-l-info-tau.vercel.app/?sansintro#casse-site), [ANOMALIE 2046](https://nuit-de-l-info-tau.vercel.app/?sansintro#anomalie-2046) | [docs/CASSE-SITE.md](docs/CASSE-SITE.md) (comment y jouer), `src/features/casse-site/`, `src/features/anomalie/` |
| **IA qu'à demander** (Cyberg) | un serveur MCP sur le site même : une IA y cherche une pièce, la lit, consulte la mémoire collective et ancre un souvenir (avec confirmation). Chaque lien qu'il renvoie pilote le site | `https://nuit-de-l-info-tau.vercel.app/mcp` | [docs/MCP.md](docs/MCP.md), `src/features/mcp/`, `api/mcp.ts` |
| **GreenSkill** (Salvia Développement) | un skill Claude Code, appelé en langage naturel (« réduis la consommation de… ») ou par `/greenskill-analyser` | [le dossier du skill](.claude/skills/greenskill-analyser/) | [docs/GREENSKILL.md](docs/GREENSKILL.md) (le rendu : coût en tokens contre gain), [README du skill](.claude/skills/greenskill-analyser/README.md) : banc d'essai sur 57 dépôts open source, 4 correctifs mesurés ; tests dans `src/features/greenskill/` |
| **Développez façon TPS** (Toyota) | la chaîne qualité du dépôt : chaque PR doit passer le gate SonarCloud (au moins 80 % de couverture sur le code nouveau), chaque push sur `main` lance l'usine qualité imposée | [SonarCloud](https://sonarcloud.io/project/overview?id=amazing-source_nuit-de-l-info) | [docs/QUALITE.md](docs/QUALITE.md), `.github/workflows/` |

## Lancer le projet

Avec Node 22 ou plus :

```bash
git clone https://github.com/amazing-source/nuit-de-l-info.git
cd nuit-de-l-info
npm ci            # installe exactement le lockfile, sans exécuter de script
npm run dev       # http://localhost:5173
npm run build     # contrôle des types et build de production dans dist/
npx vitest run    # les tests
```

Paramètres d'URL utiles : `?sansintro` (passe l'intro, qui sinon se joue à chaque chargement et s'écrit toute seule), `?texte` (la version texte, sans 3D), `?tier=low|medium|high` (force un niveau de qualité), `?sanschrono` (rien ne s'efface), `?chrono=10` (le temps passe dix fois plus vite), `?station=<id>` (conduit l'embarcation jusqu'à une pièce), `?salle` (ouvre la Salle des jeux), `?planche` (toutes les pièces sur une planche), `?debug` (réglages et compteur d'images).

## Technique

| Rôle | Outils |
|---|---|
| Base | Vite 8, React 19.3, TypeScript 7, Tailwind 4 |
| 3D | three 0.187, React Three Fiber 9, Drei 10, post-traitement ; modèles écrits en scripts Blender 5.2, compressés en Draco |
| Animation | GSAP 3.15, Motion 14 |
| État partagé | Zustand, entre la page HTML et la scène 3D |
| Données | Supabase (mémoire collective, sécurité ligne par ligne sur chaque table) ; une fonction Vercel pour le serveur MCP |
| Qualité | Vitest (plus de 800 tests), SonarCloud sur chaque PR et sur `main`, usine qualité du défi Toyota |

Les choix qui comptent :

- **HTML d'abord.** Le texte, les boutons et la navigation au clavier existent sans WebGL ; la scène 3D, chargée après, est un décor.
- **Qualité adaptative.** Trois niveaux selon la machine ; le niveau sobre reste beau et utilisable.
- **Logique testable.** La logique vit dans des fonctions simples testées sans navigateur (avec des horloges et des minuteries factices) ; les composants ne font que l'afficher.

Le code a été écrit par l'équipe avec l'aide d'assistants IA (Claude Code, Codex) ; `AGENTS.md` donne les règles qu'ils suivaient.

## Documentation

| Fichier | Contenu |
|---|---|
| [docs/CGI.md](docs/CGI.md) | la Salle des jeux (défi CGI) : où la trouver, la mécanique casino, comment l'IA choisit les cartes, les références casino |
| [docs/CASSE-SITE.md](docs/CASSE-SITE.md) | les deux casse-briques (défi Capgemini) : les ouvrir, les règles, les commandes |
| [docs/MCP.md](docs/MCP.md) | le serveur MCP du musée (défi Cyberg) : s'y brancher en deux minutes, les outils, la sécurité |
| [docs/GREENSKILL.md](docs/GREENSKILL.md) | le rendu du défi GreenSkill (Salvia) : le skill, l'étude de cas json-server, le coût en tokens contre le gain |
| [docs/QUALITE.md](docs/QUALITE.md) | la chaîne qualité (défi Toyota) : le gate des PR, l'usine qualité imposée |
| [docs/ASSETS-3D.md](docs/ASSETS-3D.md) | les modèles 3D, les sons et la musique, avec leurs crédits et licences |
| [docs/PERF.md](docs/PERF.md) | la performance sans sacrifier le rendu : budgets et techniques |
| [docs/BACKEND.md](docs/BACKEND.md) | Vercel et Supabase : hébergement, migrations, sécurité des données |
| [docs/SECURITE-NPM.md](docs/SECURITE-NPM.md) | la protection contre les paquets npm piégés |

## Structure

```
src/
  App.tsx              la page : le musée, la porte de la Salle des jeux, les deux casse-briques
  components/          la toile 3D commune (qualité adaptative, pause, arrêt hors écran)
  lib/quality.ts       niveaux low / medium / high, pause des animations
  features/
    musee/             le sujet national : intro, visite, cartels, scène 3D
    cgi/               la Salle des jeux (défi CGI)
    casse-site/        « Casser cette page » (défi Capgemini)
    anomalie/          ANOMALIE 2046 (défi Capgemini)
    mcp/               le serveur MCP (défi Cyberg)
    greenskill/        les tests du skill GreenSkill (défi Salvia)
api/mcp.ts             la fonction Vercel du serveur MCP
supabase/migrations/   le schéma de la base et ses règles de sécurité
public/models/         les modèles 3D (.glb)
.claude/skills/        le skill GreenSkill, et les skills GSAP officielles
```

Licence MIT.
