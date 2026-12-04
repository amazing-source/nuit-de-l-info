# Nuit de l'Info 2026

Dépôt de l'équipe (9 personnes) pour la nuit du **jeudi 3 au vendredi 4 décembre 2026**, de 16 h 39 à 8 h 01.

**En ligne : https://nuit-de-l-info-tau.vercel.app**, aussi à https://souvenirsdufutur.vercel.app (production = branche `main` ; chaque PR a sa propre preview).

Le starter (outillage, qualité adaptative, organisation de l'équipe) a été préparé avant ; tout le musée a été écrit **pendant** la nuit.

## Ce que nous avons construit : « Souvenirs du futur »

Notre réponse au sujet national : **le musée des réussites de l'Humanité, de 2006 à 2046**. Nous revenons de 2046, et nos souvenirs du futur s'effacent déjà.

- **Une visite sur rails.** On traverse quarante ans à bord d'une embarcation, de station en station, ou directement par la frise du haut de l'écran. Les flèches du clavier, la souris ou le doigt suffisent.
- **Des archives réelles, toutes sourcées (2006 → 2026)**, et **des souvenirs imaginés (2027 → 2046)**, chacun ancré sur un fait réel de 2026 avec sa source. Le musée dit toujours lequel est lequel.
- **Des souvenirs qui s'effacent.** Dans l'aile du futur, le temps est compté : un souvenir que l'on n'« ancre » pas se brouille, puis disparaît. Chaque ancrage est compté dans une mémoire collective, partagée entre les visiteurs.
- **Chaque pièce s'examine de près.** Un clic sur la pièce (ou la touche E) : la caméra quitte l'embarcation et tourne autour d'elle, et ses « faits divers » s'affichent tout autour.
- **Quatre époques, quatre ambiances** : les archives et les laboratoires, les années du ciel, les années où l'on répare, le monde réparé. Chacune a ses couleurs, son décor et ce qui flotte dans son ciel.
- **Tout est fait maison** : les modèles 3D sont écrits en scripts Blender, les bruitages sont synthétisés dans le navigateur (chaque année a sa note), la musique est dans le domaine public (voir `docs/ASSETS-3D.md`).
- **Accessible et sobre** : tout le contenu est dans la page (la 3D est décorative), une version texte existe (`?texte`), la pause arrête tout, et un mode sobre s'active seul sur les petites machines (`?tier=low` pour le voir).

## Où trouver chaque défi

Tous les défis sont dans le même site ou dans ce dépôt. Les liens directs passent l'intro (`?sansintro`) : il reste à cliquer « Entrer » sur l'écran de chargement, le clic qui autorise le son.

| Défi | Où le trouver | Lien direct | Code et preuves |
|---|---|---|---|
| **Sujet national** : le musée des réussites de l'Humanité | toute la visite, de 2006 à 2046 | [le musée](https://nuit-de-l-info-tau.vercel.app) | `src/features/musee/` |
| **All in sur l'expérience utilisateur** (CGI) | la porte « Salle des jeux », en bas à droite. Obscura, la croupière, fait signe d'elle-même quand la visite accroche (trois clics à côté, un bouton martelé, un souvenir effacé). Elle distribue dix cartes d'accessibilité (Cartel géant, Contraste royal, Salle calme, Audioguide…) : chaque carte gardée change tout le musée, et un ticket de caisse les rapporte sur un autre appareil | [la salle des jeux](https://nuit-de-l-info-tau.vercel.app/?sansintro&salle) | [docs/CGI.md](docs/CGI.md) (le guide du jury), `src/features/cgi/` |
| **Casse-site** (Capgemini) | le bouton « Casser cette page », la touche B ou le lien du plan : chaque mot, bouton et point de la frise devient une brique, à sa vraie place. Quand la date du cartel cède, la page s'effondre, puis le musée se reconstruit. Et ANOMALIE 2046, le jeu de Marie repris aux couleurs de Capgemini (lien du plan) : on casse la corruption pour rendre leurs mots aux cartels | [casser la page](https://nuit-de-l-info-tau.vercel.app/?sansintro#casse-site), [ANOMALIE 2046](https://nuit-de-l-info-tau.vercel.app/?sansintro#anomalie-2046) | [docs/CASSE-SITE.md](docs/CASSE-SITE.md) (comment y jouer), `src/features/casse-site/`, `src/features/anomalie/` |
| **IA qu'à demander** (Cyberg) | un serveur MCP sur le site même : une IA y cherche une pièce, la lit, consulte la mémoire collective et ancre un souvenir (avec confirmation). Chaque lien qu'il renvoie pilote le site | `https://nuit-de-l-info-tau.vercel.app/mcp` | [docs/MCP.md](docs/MCP.md), `src/features/mcp/`, `api/mcp.ts` |
| **GreenSkill** (Salvia Développement) | un skill Claude Code, appelé en langage naturel (« réduis la consommation de… ») ou par `/greenskill-analyser` | [le dossier du skill](.claude/skills/greenskill-analyser/) | [docs/GREENSKILL.md](docs/GREENSKILL.md) (le rendu : coût en tokens contre gain), [README du skill](.claude/skills/greenskill-analyser/README.md) : banc d'essai sur 57 dépôts open source, 4 correctifs mesurés ; tests dans `src/features/greenskill/` |
| **Développez façon TPS** (Toyota) | la chaîne qualité du dépôt : chaque PR doit passer le gate SonarCloud (au moins 80 % de couverture sur le code nouveau), chaque push sur `main` lance l'usine qualité imposée | [SonarCloud](https://sonarcloud.io/project/overview?id=amazing-source_nuit-de-l-info) | [docs/QUALITE.md](docs/QUALITE.md), `.github/workflows/` |

## Démarrer (5 minutes)

Prérequis : Node 22 ou plus (`node -v`), Git, un compte GitHub invité sur ce dépôt.

```bash
git clone https://github.com/amazing-source/nuit-de-l-info.git
cd nuit-de-l-info
npm ci            # installe exactement le lockfile, sans exécuter de script
npm run dev       # http://localhost:5173
```

Paramètres d'URL utiles : `?debug` (curseurs Leva + compteur FPS/GPU), `?tier=low|medium|high` (force un niveau de qualité).
Pour le musée : `?sansintro` (passe l'intro, qui se joue sinon à chaque chargement et s'écrit toute seule), `?sanschrono` (rien ne s'efface, pratique pour une démonstration), `?chrono=10` (le temps passe dix fois plus vite), `?texte` (la version texte, sans 3D), `?planche` (toutes les pièces sur une planche).

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de dev avec rechargement instantané |
| `npm run build` | contrôle des types (TypeScript 7) + build de production dans `dist/` |
| `npm run preview` | sert le build de production en local |
| `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp` | compresse un modèle 3D (outil téléchargé à la demande ; nos modèles sortent déjà compressés en Draco de Blender) |

## La stack (versions figées, vérifiées le 3 décembre)

| Rôle | Outil | Pourquoi |
|---|---|---|
| Base | Vite 8, React 19.3, TypeScript 7, Tailwind 4 | build en moins d'une seconde, pas de rendu serveur qui gêne WebGL |
| 3D | three 0.187, React Three Fiber 9.8, Drei 10 | stable ; R3F 10 (WebGPU) est encore en alpha. **Ne pas monter three en 0.188** : `postprocessing` ne le supporte pas encore |
| Effets | @react-three/postprocessing 3 | bloom, grain, aberration chromatique en une seule passe |
| Physique | Rapier (`@react-three/rapier` en 3D, `@dimforge/rapier2d-compat` pour des éléments HTML) | collisions continues : une balle rapide ne traverse pas les briques |
| Animation | GSAP 3.15 (gratuit, tous les plugins : SplitText, Flip, ScrollTrigger…), Motion 14, Lenis | GSAP pour les chorégraphies, Motion pour l'UI React |
| Réglages | Leva | l'IA expose les valeurs, un humain règle à l'œil |
| État partagé | Zustand | partager l'état entre la page HTML et la scène 3D |
| Assets | Blender 5.2 en ligne de commande (`tools/blender/bake.py`), glTF-Transform | éclairage cuit = beau et rapide |

## Règles d'or

1. **`main` est toujours déployable.** Tout passe par une pull request ; la CI (`build`) doit être verte. Voir [CONTRIBUTING.md](CONTRIBUTING.md).
2. **La page HTML d'abord, la 3D ensuite.** Le texte, les boutons et le clavier marchent sans WebGL ; la 3D se charge après, en `lazy()`.
3. **Le look ne se sacrifie pas, il s'optimise** : éclairage cuit, compression, qualité adaptative. Voir [docs/PERF.md](docs/PERF.md).
4. **Aucune dépendance ajoutée sans relire [docs/SECURITE-NPM.md](docs/SECURITE-NPM.md).**
5. **Vérifier à l'écran** sur ordi et en largeur mobile avant chaque PR (capture dans la PR).

## Documentation

| Fichier | Contenu |
|---|---|
| [docs/ORGANISATION.md](docs/ORGANISATION.md) | rôles des 9, déroulé heure par heure, choix des défis, livrables |
| [CONTRIBUTING.md](CONTRIBUTING.md) | branches, PR, conflits, déploiement |
| [docs/DESIGN.md](docs/DESIGN.md) | 8 sites primés décortiqués, les 10 techniques à fort impact, comment diriger l'IA |
| [docs/PERF.md](docs/PERF.md) | optimisation sans perdre le look, budgets chiffrés |
| [docs/ASSETS-3D.md](docs/ASSETS-3D.md) | Blender headless, modèles IA (et leurs licences), compression |
| [docs/RESSOURCES.md](docs/RESSOURCES.md) | dépôts GitHub, vidéos, outils de rétro-ingénierie |
| [docs/BACKEND.md](docs/BACKEND.md) | Vercel (hébergement, previews) et Supabase (base de données, RLS, migrations) |
| [docs/SECURITE-NPM.md](docs/SECURITE-NPM.md) | se protéger des paquets piégés |
| [docs/CASSE-SITE.md](docs/CASSE-SITE.md) | le casse-briques (défi Capgemini) : l'ouvrir, les règles, les commandes |
| [docs/CGI.md](docs/CGI.md) | la Salle des jeux (défi CGI) : où la trouver, la mécanique casino, comment l'IA choisit les cartes, les références casino |
| [docs/MCP.md](docs/MCP.md) | le serveur MCP du musée (défi « IA qu'à demander ») : s'y brancher en deux minutes, les outils, la sécurité |
| [docs/GREENSKILL.md](docs/GREENSKILL.md) | le rendu du défi GreenSkill (Salvia) : le skill, l'étude de cas json-server, le coût en tokens contre le gain, le banc d'essai |
| [docs/QUALITE.md](docs/QUALITE.md) | la chaîne qualité du défi Toyota : le gate des PR, l'alerte acceptée, que faire si le gate bloque |
| [AGENTS.md](AGENTS.md) | consignes pour Claude Code, Codex, Cursor… |

## Structure

```
src/
  App.tsx              page HTML (contenu accessible) + scène 3D chargée en différé
  components/Stage.tsx toile 3D commune : qualité adaptative, pause, arrêt hors écran
  lib/quality.ts       niveaux low / medium / high, pause des animations
  scenes/              scènes 3D (DemoScene = démo technique à remplacer)
  features/            un dossier par piste (sujet national, chaque défi)
public/models/         modèles .glb déjà optimisés
tools/blender/bake.py  cuisson de l'éclairage + export GLB
.claude/skills/        skills GSAP officielles (chargées par Claude Code)
```

Licence MIT.
