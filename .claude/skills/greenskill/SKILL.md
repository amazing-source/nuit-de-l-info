---
name: greenskill
description: Détecte et corrige le code qui gaspille des ressources (CPU, mémoire, entrées/sorties, réseau, front) sans changer son comportement, puis chiffre le gain contre le coût en tokens. À utiliser quand on demande de « réduire la consommation » d'un code, de le rendre plus sobre, plus léger, plus green ou éco-conçu, de chasser le gaspillage, ou de lancer /greenskill-analyser. Couvre JavaScript/TypeScript, React, three.js/React Three Fiber, Python, C#, Java, PHP et les assets du front.
---

# GreenSkill : chasser le code qui gaspille

Ce skill doit être **sobre lui-même** : un script sans IA repère d'abord, le modèle ne lit ensuite que les zones suspectes. Ne jamais lire tout un projet « pour voir ».

`<skill>` désigne le dossier de ce fichier (`.claude/skills/greenskill`).

## 1. Cadrer (sans lire de code)

- **Cible** : le chemin ou le code donné par l'utilisateur. Rien de précis : tout le dépôt. « Mes changements » : option `--changed`.
- **Mode** : « analyse » ou `/greenskill-analyser` sans autre précision → détecter, corriger ce qui est sûr, proposer le reste. « Analyse seulement » / `--dry-run` → ne rien modifier.
- Noter l'heure de début : elle sert au comptage des tokens (étape 6).

## 2. Repérer avec le script (coût : quasi nul)

```bash
node <skill>/scripts/scan.mjs <cible>            # ajoute --changed, --min medium, --json si utile ; --all inclut tests et docs
```

Le script affiche une ligne par signalement (`GRAVITÉ règle fichier:ligne extrait`) et la liste des **références à charger**. Sans Node : `rg` avec les motifs de la règle concernée, dans la référence.

Aucun signalement : le dire, proposer une revue manuelle ciblée (le fichier « chaud » que l'utilisateur désigne), et s'arrêter là.

## 3. Charger seulement les références utiles

Lire **uniquement** les fichiers listés par le script, et dans chacun **uniquement** la section des règles signalées (titres `## <id-de-règle>`) :

| Fichier | Contenu |
|---|---|
| `references/js-ts.md` | JavaScript, TypeScript, Node |
| `references/react-three.md` | React, three.js, React Three Fiber, animations |
| `references/python.md` | Python, pandas, ORM |
| `references/csharp-java.md` | C#, .NET, Java |
| `references/php.md` | PHP |
| `references/front-assets.md` | images, modèles 3D, polices, sons, bundle |
| `references/mesure.md` | protocole de mesure et facteurs d'énergie (étape 6) |
| `references/rapport.md` | format du rapport (étape 7) |

## 4. Confirmer ou rejeter chaque signalement

Pour chaque signalement, par gravité décroissante :

1. Lire **la fenêtre** autour de la ligne (environ 30 lignes, la fonction entière si elle est courte), pas le fichier entier.
2. Décider : **confirmé**, **faux positif** (le dire en une ligne), ou **à mesurer** (impact incertain).
3. Évaluer le volume réel : un O(n²) sur 5 éléments ne vaut pas un correctif. La gravité finale tient compte de la fréquence (par image, par requête, au démarrage, une fois).
4. Dans ces mêmes fenêtres seulement, noter un gaspillage voisin que le script ne voit pas, en particulier **d'une fonction à l'autre** : une fonction qui parcourt toute une collection, appelée depuis un `.map` ou une boucle (le script ne suit pas les appels).

## 5. Corriger sans changer le comportement

Règles strictes :

- **Même résultat, même ordre, mêmes erreurs, mêmes effets de bord.** Vérifier en particulier : ordre des éléments, doublons, `null`/`undefined`, exceptions levées, ordre des appels réseau quand il compte, limites de débit d'une API.
- **Plus petit diff possible**, dans le style du fichier. Pas de refonte, pas de renommage.
- **Aucune dépendance ajoutée** sans accord humain (voir `AGENTS.md` du dépôt s'il existe). Préférer la bibliothèque standard.
- Correctif risqué (concurrence, cache qui peut servir des données périmées, changement d'API) : **ne pas l'appliquer**, le proposer dans le rapport avec le risque.
- Respecter les consignes du dépôt (`AGENTS.md`, `CLAUDE.md`, `docs/PERF.md`).

Après correction : lancer la vérification du projet si elle existe et qu'elle est rapide (`npm run build`, tests, `tsc --noEmit`, `pytest -q` sur le module touché). Une vérification qui échoue : annuler ce correctif.

## 6. Chiffrer (seulement si demandé, ou pour les correctifs « high »)

- **Gain** : isoler l'avant et l'après dans deux modules et lancer le banc d'essai, qui vérifie aussi que les résultats sont identiques :
  ```bash
  node <skill>/scripts/bench.mjs avant.mjs apres.mjs --runs 30 --out bench.json
  ```
  Format des modules et autres langages : `references/mesure.md`.
- **Coût** : tokens de cette session (entrée, cache, sortie) :
  ```bash
  node <skill>/scripts/tokens.mjs --since <heure de début>
  ```
- **Point d'équilibre** : nombre d'exécutions du code corrigé qui remboursent les tokens :
  ```bash
  node <skill>/scripts/breakeven.mjs --tokens tokens.json --bench bench.json [--runs-per-day N]
  ```
  Toujours donner la fourchette (scénarios bas, médian, haut) : les facteurs d'énergie sont des hypothèses, à présenter comme telles.

## 7. Rapporter

Suivre `references/rapport.md` : un tableau (problème, fichier:ligne, gravité, ressource, correctif, gain estimé ou mesuré, statut), puis les faux positifs écartés, les propositions non appliquées, le coût en tokens et le point d'équilibre. Court : pas de cours sur le green IT, des faits.
