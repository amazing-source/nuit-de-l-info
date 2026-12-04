# Se protéger des paquets npm piégés

## Pourquoi c'est sérieux

- **Shai-Hulud** (septembre 2025) : un ver auto-réplicant a compromis plus de 500 paquets ([CISA](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem)).
- **ChainDrop** (août 2026) : variante du même ver, plus de 2 200 versions malveillantes de 440 paquets, partie du compte GitHub volé d'un mainteneur ([Microsoft](https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/)).
- Le schéma est toujours le même : une version piégée d'un paquet connu s'exécute **à l'installation** (script `postinstall`), vole les jetons npm et GitHub de la machine, puis se republie ailleurs. Elle est en général repérée et retirée en quelques heures ou quelques jours.

## Ce que le dépôt fait déjà

| Protection | Où | Effet |
|---|---|---|
| `ignore-scripts=true` | `.npmrc` | aucun script d'installation ne s'exécute, ni chez vous ni en CI |
| `before=2026-11-26` | `.npmrc` | npm ne choisit que des versions publiées au moins 7 jours avant la nuit : la quarantaine qui laisse le temps de retirer une version piégée |
| `save-exact=true` + `package-lock.json` | `.npmrc`, dépôt | versions exactes, empreintes d'intégrité vérifiées à chaque `npm ci` |
| `npm ci` | README, CI | installe exactement le lockfile, sans rien résoudre de nouveau |
| Dependency review | `.github/workflows/ci.yml` | une PR qui ajoute un paquet vulnérable ou signalé malveillant échoue |
| GitHub Actions figées par SHA | `.github/workflows/ci.yml` | un tag d'action peut être déplacé par un attaquant, pas un commit |
| Signatures vérifiées | `npm audit signatures` | au 3 décembre : 358 paquets avec signature du registre valide, 81 avec attestation de provenance (après ajout de `@supabase/supabase-js`) |

Aucune dépendance actuelle n'a de script `preinstall`/`install`/`postinstall` actif : `ignore-scripts` ne casse rien. Si un jour un paquet en a vraiment besoin, on en discute avant.

## Ajouter une dépendance (5 minutes, pas moins)

1. **En a-t-on besoin ?** Drei, three-stdlib, GSAP et Motion couvrent déjà énormément. Regarder d'abord dedans.
2. **Le nom exact.** Les faux paquets imitent les vrais : `@react-three/fiber` (pas `react-three-fiber`, ancien nom), `three` (pas `threejs` ni `three-js`). Les IA **inventent** parfois des noms de paquets que des attaquants enregistrent ensuite (« slopsquatting ») : vérifier que le paquet existe, qu'il est populaire, et qu'il a un vrai dépôt.
3. **Le vérifier :**
   ```bash
   npm view <paquet> name version time.modified maintainers repository.url
   ```
   Méfiance si : mainteneur changé récemment, première publication il y a quelques jours, pas de dépôt, téléchargements faibles pour un nom très générique.
4. **L'installer normalement** (le `.npmrc` s'applique) : `npm install <paquet>`.
5. **Contrôler :** `npm audit signatures`, puis le mentionner dans la PR. Toute PR qui touche `package.json` ou `package-lock.json` est relue par l'intégrateur.

## Jamais

- Mettre `--ignore-scripts=false` ou modifier le `.npmrc` « pour que ça marche ».
- `npm audit fix --force` : il peut monter des versions majeures et sortir de la quarantaine.
- `npm install -g` ou `npx paquet@latest` d'un outil inconnu, même suggéré par une IA.
- `curl ... | sh` copié d'un tutoriel.
- Commiter un `.env`, une clé d'API ou un jeton : ce dépôt est public.

## Alertes corrigées (4 décembre, pendant la nuit)

`npm audit` ne signale plus rien. Ce qui a été fait, avec l'accord de Dilan :

- **cross-spawn, critique** : injection de commande sous Windows quand on lance un fichier `.bat`/`.cmd` avec des arguments non fiables ([GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)). Il arrivait via `@react-three/drei` → `cross-env`, que rien n'exécute ici, mais l'audit du défi Toyota (Trivy) le compte. La version corrigée (7.1.2, du 29 novembre) est forcée par `overrides` dans `package.json`. **C'est la seule exception à la quarantaine** : même mainteneur, mêmes dépendances que 7.0.6, 23 Ko, et les scripts d'installation restent coupés. Le lockfile a été vérifié paquet par paquet : rien d'autre n'a changé.
- **glob / minimatch, modérée** (déni de service) : arrivait via l'outil `@gltf-transform/cli`, que plus rien n'utilise (tous les modèles du dépôt sortent compressés en Draco de l'exportateur glTF de Blender). Il est retiré des dépendances ; pour s'en servir ponctuellement : `npx @gltf-transform/cli optimize …`, téléchargé à la demande.

## Si votre npm est en 11.10 ou plus

`min-release-age=7` (en jours) est l'équivalent moderne de `before`. Ne pas mettre les deux : npm refuse. On garde `before` parce qu'il marche avec toutes les versions de npm de l'équipe.
