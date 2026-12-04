# Consignes pour les agents IA (Claude Code, Codex, Cursor, Copilot…)

Projet de la Nuit de l'Info 2026 : une équipe de 9 étudiants, une nuit, un site web interactif et en 3D. Le texte visible par l'utilisateur est en **français** ; noms de variables et commits en anglais ; commentaires de code en français, courts, seulement quand le « pourquoi » n'est pas évident.

## La stack est figée

- Vite 8, React 19.3, TypeScript 7 (`tsc --noEmit`), Tailwind 4.
- three **0.187.0** (ne pas monter : `postprocessing` ne supporte pas 0.188), React Three Fiber **9** (pas la v10 alpha), Drei 10, @react-three/postprocessing 3, @react-three/rapier 2, GSAP 3.15 (tous les plugins sont gratuits et dans le paquet `gsap`), Motion 14 (importer depuis `motion/react`, utiliser `m` + `LazyMotion`), Lenis, Leva, Zustand.
- **WebGL 2, pas de WebGPU/TSL** cette nuit (voir docs/PERF.md).

## Interdits sans accord explicite d'un humain

- Ajouter, retirer ou mettre à jour une dépendance. Si une dépendance semble nécessaire, le dire et attendre (docs/SECURITE-NPM.md). Ne jamais inventer un nom de paquet.
- Modifier `.npmrc`, `package-lock.json` à la main, `.github/`, ou lancer `npm audit fix`.
- `git push --force`, `git reset --hard`, réécrire l'historique, pousser sur `main`.
- Écrire un secret dans le code : le dépôt est public.

## Architecture

- **HTML d'abord.** Le contenu, les boutons et la navigation au clavier existent dans le DOM et marchent sans WebGL. La toile 3D est décorative (`aria-hidden`) ou doublée d'une alternative HTML.
- **Toute scène 3D** est un composant chargé en `lazy()` et rendu dans `<Stage>` (`src/components/Stage.tsx`), qui gère DPR, qualité adaptative, pause et arrêt hors écran.
- **Respecter les niveaux de qualité** : lire `useQuality((s) => s.tier)`. Ce qui est lourd (physique, post-traitement, ombres en temps réel, particules nombreuses) est réservé à `medium`/`high` et chargé en `lazy()` séparé. `low` doit rester beau et utilisable.
- **Respecter la pause** : `useQuality((s) => s.paused)` arrête toute animation continue ; `prefersReducedMotion` est respecté (GSAP : `gsap.matchMedia()`).
- Chaque piste travaille dans `src/features/<piste>/`. Ne modifier `src/components/`, `src/lib/` ou `App.tsx` que si la tâche le demande.

## Base de données (détails dans docs/BACKEND.md)

- Supabase, via `src/lib/supabase.ts` (qui vaut `null` si les variables manquent : gérer ce cas). Ne l'importer que dans les fonctionnalités qui en ont besoin.
- Tout changement de schéma passe par un fichier dans `supabase/migrations/`, avec la table **et** ses politiques RLS. Jamais de changement à la main dans le tableau de bord, jamais de `supabase db push` sans l'intégrateur.
- Seules la clé `publishable` et l'URL vont dans le front. Une clé secrète (`sb_secret_…`, clé d'API d'IA) ne va que dans une fonction serveur, jamais dans `.env` ni dans le dépôt.

## Performance (détails dans docs/PERF.md)

- Zéro allocation dans `useFrame` ; jamais de `setState` à chaque image ; muter des refs.
- Objets répétés : instanciation. Ombres : cuites ou `ContactShadows frames={1}`. Un seul `EffectComposer`.
- Modèles dans `public/models/`, compressés en Draco dès l'export de Blender (pour un modèle venu d'ailleurs : `npx @gltf-transform/cli optimize`).
- Éclairage cuit dès que la scène est statique (`tools/blender/bake.py`).

## Blender

- Toujours en ligne de commande : `blender -b --factory-startup --python-exit-code 1 -P script.py -- args`.
- L'API a changé en 4.x/5.x : relire le tableau des pièges dans docs/ASSETS-3D.md avant d'écrire du `bpy`.
- Rendre une image PNG d'aperçu et la regarder avant de déclarer un modèle terminé.

## Design

- Lire docs/DESIGN.md. Une idée forte, une direction artistique stricte (une police principale, 2 à 4 couleurs), une réponse à chaque action.
- Éviter les réflexes génériques (grilles bento, dégradés violets, verre dépoli partout) sauf demande explicite.
- Exposer les valeurs de réglage (couleurs, intensités, durées, ressorts) dans Leva pour qu'un humain les règle avec `?debug`.

## Vérifier avant de dire « fini »

1. `npm run build` passe (types + build).
2. Ouvrir la page (`npm run dev` ou `npm run preview`) et regarder : capture en 1440 x 900 **et** en 390 x 844, console sans erreur.
3. Tester `?tier=low` : la page reste belle et utilisable.
4. Pour la 3D : `?debug` et vérifier les FPS et le nombre d'appels de dessin.
5. Dire ce qui a été vérifié, et ce qui ne l'a pas été.
