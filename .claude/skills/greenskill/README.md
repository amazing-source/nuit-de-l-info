# GreenSkill : défi Nuit de l'Info 2026

Un skill Claude qui **repère et corrige le code qui gaspille des ressources**, puis prouve, chiffres à l'appui, que le jeu en vaut la chandelle : tokens dépensés contre énergie économisée.

**Démonstration chiffrée sur 8 projets open source : [demo/RAPPORT-DEMO.md](demo/RAPPORT-DEMO.md).** Sur json-server, −98 % de CPU par requête `?_embed=`, résultat identique, remboursé après environ 23 000 requêtes (scénario médian). Un neuvième projet, testhunch, sert de cas témoin : rien à corriger, et cinq faux positifs du détecteur éliminés.

Les deux exemples du défi (concaténation de chaînes en boucle en C#, appel de service en boucle) sont couverts ; la référence C# cite les règles Creedengo correspondantes (GCI75, GCI72), sources : [creedengo-rules-specifications](https://github.com/green-code-initiative/creedengo-rules-specifications).

## L'utiliser

Depuis la racine du dépôt, dans Claude Code :

- en langage naturel : « réduis la consommation de `src/features/musee` » ;
- par commande : `/greenskill-analyser src/features/musee` (options `--changed`, `--dry-run`, `--mesurer`).

Ailleurs : copier `.claude/skills/greenskill/` et `.claude/commands/greenskill-analyser.md` dans le projet (ou dans `~/.claude/` pour tous les projets).

## Comment il reste sobre

1. **`scripts/scan.mjs`** : un script Node sans dépendance repère les anti-patterns par règles (une cinquantaine, 6 langages + assets), en suivant les contextes « chauds » : boucles, callbacks d'itération, boucles d'image. Coût : zéro token, quelques millisecondes.
2. Le modèle ne lit que **la référence du langage concerné** (`references/`) et **les lignes signalées**, jamais tout le projet.
3. Il confirme ou écarte chaque signalement, corrige sans changer le comportement, vérifie (build, tests, banc d'essai).

## Prouver le gain

| Script | Rôle |
|---|---|
| `scripts/bench.mjs` | avant/après dans des processus neufs : temps CPU, pic mémoire, appels réseau ; **refuse** un correctif qui change le résultat |
| `scripts/tokens.mjs` | tokens réellement consommés, lus dans le journal de la session Claude Code |
| `scripts/breakeven.mjs` | point d'équilibre en 3 scénarios (optimiste, médian, pessimiste) |

Méthode et hypothèses : [references/mesure.md](references/mesure.md).

Essai rapide :

```bash
node .claude/skills/greenskill/tests/run.mjs                      # le détecteur trouve tout ce qui est attendu, rien de plus
node .claude/skills/greenskill/scripts/bench.mjs .claude/skills/greenskill/examples/n-plus-1/avant.mjs .claude/skills/greenskill/examples/n-plus-1/apres.mjs
```

## Contenu

```
greenskill/
  SKILL.md              instructions pour Claude (chargées seulement quand le skill sert)
  references/           un catalogue par langage, chargé à la demande + mesure + format du rapport
  scripts/              scan, bench, tokens, breakeven (Node ≥ 22, aucune dépendance)
  examples/             un cas avant/après prêt à mesurer
  demo/                 la démonstration sur des projets open source (rapport, banc d'essai, patch)
  tests/                fixtures volontairement mal codées + vérification du détecteur
```
