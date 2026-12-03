# Travailler à 9 sur le même dépôt

Objectif : personne n'attend personne, et `main` ne casse jamais. À 4 h du matin, la procédure doit être automatique.

## Le cycle d'une tâche

1. **Prendre une issue** sur GitHub (ou en créer une avec le modèle « Tâche ») et s'**assigner**. Une tâche = une personne, deux heures au maximum. Plus gros : découper.
2. **Créer une branche** depuis `main` à jour :
   ```bash
   git switch main && git pull
   git switch -c casse-site/raquette      # <piste>/<sujet-court>
   ```
3. **Commiter souvent**, petits commits au présent : `Add paddle physics`, `Fix title overflow on mobile`.
4. **Pousser et ouvrir la PR tôt** (en brouillon si besoin) :
   ```bash
   git push -u origin casse-site/raquette
   gh pr create --fill --draft
   ```
   Chaque PR obtient sa preview Vercel (le lien apparaît dans la PR) : c'est elle qu'on montre, pas une capture.
5. **Fusionner** quand la CI est verte : bouton « Squash and merge ». La branche est supprimée automatiquement.

## Ce que le dépôt impose

- `main` est protégée : pas de push direct, pas de force-push, pas de suppression. Tout passe par une PR dont la vérification `build` est verte.
- Aucune relecture obligatoire, pour ne bloquer personne. En revanche, **toute PR qui touche `src/components/`, `src/lib/`, `package.json` ou `package-lock.json` est relue par l'intégrateur** (voir docs/ORGANISATION.md).
- Fusion en squash uniquement : un commit propre par PR dans `main`.

## Éviter les conflits

- **Chacun dans son dossier** : `src/features/<piste>/`. Les fichiers partagés (`App.tsx`, `src/components/`, `src/lib/`, `package.json`) : on annonce sur le canal avant d'y toucher.
- **Récupérer `main` souvent** dans sa branche (toutes les heures, et avant d'ouvrir la PR) :
  ```bash
  git fetch origin && git merge origin/main
  ```
- Conflit sur `package-lock.json` : ne pas l'éditer à la main. Prendre la version de `main`, puis relancer l'installation de son paquet :
  ```bash
  git checkout origin/main -- package-lock.json package.json
  npm install <le-paquet-que-tu-avais-ajouté>
  ```
- Conflit ailleurs : le résoudre avec la personne concernée, pas seul.

## Jamais

- `git push --force` sur une branche partagée, `git reset --hard` sur du travail non poussé.
- Commiter un secret (clé d'API privée, mot de passe, `.env.local`). Le `.env` commité ne contient que des valeurs publiques ; les secrets vont dans les variables d'environnement de Vercel, jamais dans le code : ce dépôt est **public**.
- Ajouter une dépendance sans suivre docs/SECURITE-NPM.md.
- Fusionner une PR rouge « parce que c'est urgent ». Si la CI bloque à 7 h, prévenir l'intégrateur.

## Déployer

- **Vercel** (en place) : chaque PR a sa preview publique, chaque fusion dans `main` met en production en une minute environ. Rien à faire de plus. Détails et base de données : [docs/BACKEND.md](docs/BACKEND.md).
- **GitHub Pages** (secours, sans compte externe) : Settings → Pages → Source « GitHub Actions », puis ajouter un workflow de déploiement avec `BASE_PATH=/nuit-de-l-info/` dans l'étape de build.

## Avec une IA (Claude Code, Codex, Cursor…)

Elle lit `AGENTS.md` (et `CLAUDE.md` pour Claude Code). Avant de pousser du code généré : le relire, le lancer, regarder le résultat à l'écran. Chacun doit pouvoir expliquer au jury ce qu'il a fusionné.
