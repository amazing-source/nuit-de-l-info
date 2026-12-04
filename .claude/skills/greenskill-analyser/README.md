# GreenSkill : défi Salvia Développement, Nuit de l'Info 2026

Un skill Claude qui **détecte et corrige les structures de code qui surconsomment** (CPU, mémoire, entrées/sorties, base de données, réseau), sans changer le comportement, et qui mesure le gain quand c'est possible. C# et .NET d'abord, puis TypeScript/JavaScript (notre musée en React Three Fiber), Python, Java et PHP.

## L'utiliser

Depuis la racine du dépôt, dans Claude Code, les deux formes demandées par le défi :

- en langage naturel : « réduis la consommation de `src/features/musee/scene/Decor.tsx` » ;
- par commande : `/greenskill-analyser Services/Quittances --dry-run` (options `--dry-run`, `--mesurer`).

Ailleurs : copier le dossier `.claude/skills/greenskill-analyser/` dans `.claude/skills/` du projet (ou dans `~/.claude/skills/` pour tous les projets). Le dossier suffit : depuis la fusion des commandes dans les skills, il fournit aussi la commande `/greenskill-analyser`.

## Les deux exemples du défi, en C#

```text
$ node scripts/scan.mjs --code cs < tests/fixtures/Bad.cs.txt
HIGH   cs-http-loop                   extrait:40  | var r = await client.GetAsync(u);
HIGH   cs-sql-loop [GCI72]            extrait:51  | cmd.ExecuteNonQuery();
HIGH   cs-sql-loop [GCI72]            extrait:52  | var bail = _context.Baux.FirstOrDefault(b => b.LocataireId == l.Id);
HIGH   cs-sql-loop [GCI72]            extrait:54  | _context.SaveChanges();
HIGH   cs-str-concat-loop [GCI75]     extrait:27  | result += line + ";";
```

La concaténation de chaînes en boucle (Creedengo **GCI75**) et l'appel de service web en boucle sont couverts, avec le N+1 SQL (**GCI72**) en ADO.NET, EF Core et Dapper, puis ce qu'on trouve dans une application de gestion : `HttpClient` recréé, LINQ en O(n²), `IEnumerable` parcouru deux fois, export construit en mémoire, `XmlSerializer` qui fuit, `.Result` bloquant, SQL concaténé qui pollue le cache de plans de SQL Server. Chaque règle a son avant/après et ses pièges dans [references/csharp.md](references/csharp.md), avec l'identifiant Creedengo quand il existe (GCI69, 72, 75, 86, 87, 91).

## Les chiffres (tout est rejouable)

| Mesure | Valeur | Comment |
|---|---|---|
| Corpus | **57 dépôts open source**, 167 000 fichiers, **19,2 millions de lignes** de production | 27 en C# (nopCommerce, OrchardCore, Umbraco, Bitwarden, Jellyfin, Hangfire, Quartz.NET…), 11 en TS/JS, 7 en Python, 6 en Java, 6 en PHP ; épinglés sur un commit ([corpus.json](demo/corpus/corpus.json)) |
| Débit du détecteur | **DEBIT lignes par seconde, 0 token** | un seul processus Node, Windows, portable de l'équipe ([resultats.md](demo/corpus/resultats.md)) |
| Contexte lu par le modèle | **CONTEXTE % des lignes** du corpus | fenêtres de ±15 lignes autour de chaque signalement + SKILL.md + références utiles, contre la lecture des fichiers entiers (4 caractères par token, estimation) |
| Précision du détecteur | **PRECISION** | échantillons tirés au hasard (graine fixe), lus et étiquetés un par un ; détail plus bas |
| Correctifs mesurés | **−84 % à −99 % de CPU**, résultat identique | 4 fonctions réelles (json-server, excalidraw, medusa, strapi), banc d'essai en processus neufs |

### Précision : mesurée, corrigée, remesurée

Le détecteur est volontairement large : il désigne des zones à lire, et c'est le modèle (étape 4 du skill) qui confirme ou écarte en lisant chaque fenêtre. Chaque faux positif coûte donc des tokens. Nous avons mesuré sa précision en tirant au hasard des signalements dans le corpus et en lisant chacun (étiquetage fait par des agents Claude Opus 5.5 avec une définition écrite, pas par un humain ; les étiquettes et leurs raisons sont publiées dans [demo/corpus/](demo/corpus/)).

PRECISION_TABLE

Les raisons des faux positifs du premier passage ont guidé les correctifs du détecteur : source d'un `foreach` évaluée une seule fois, chaîne déclarée dans la boucle, boucles de nouvelles tentatives, requêtes EF Core traduites en SQL `IN`, petite collection propre à chaque élément, `First()` sans prédicat. Le second passage a été tiré avec une **autre graine**, pour ne pas mesurer le détecteur sur les exemples qui ont servi à le corriger.

### Correctifs mesurés (JavaScript, faute de SDK .NET sur la machine)

| Projet (licence) | Fonction | Taille réaliste | CPU par appel avant → après | Résultat |
|---|---|---|---|---|
| json-server (MIT) | `Service.find` + `embed` | 1 000 posts, 10 000 commentaires | 278 → 5,2 ms (**−98 %**) | identique |
| medusa (MIT) | réponse de `update-product-variants` | 3 000 variantes | 246,6 → 3,1 ms (**−99 %**) | identique |
| strapi (MIT) | `findUniqueUID` | 8 000 brouillons | 156,4 → 17,2 ms (**−89 %**) | identique |
| excalidraw (MIT) | `getSelectedItems` | 6 000 éléments de bibliothèque | 76,6 → 12,6 ms (**−84 %**) | identique |

Dossiers : [demo/json-server-embed](demo/json-server-embed) et [demo/mesures](demo/mesures). Chaque correctif a été passé au banc d'essai, qui compare l'empreinte des deux résultats et **refuse** un correctif volontairement faux (contre-épreuve faite sur json-server et medusa). Point d'équilibre tokens/énergie du correctif json-server : environ 23 000 requêtes dans le scénario médian ([demo/RAPPORT-DEMO.md](demo/RAPPORT-DEMO.md)).

Rejouer : `node scripts/corpus.mjs plan --dir corpus > clone.sh`, relire puis `bash clone.sh`, et `node scripts/corpus.mjs scan --dir corpus --md resultats.md`. Les dépôts sont seulement lus, jamais construits ni exécutés.

## Ce qui a changé dans cette version, et pourquoi

Recherche faite le 4 décembre 2026 sur la documentation officielle (pages publiques) : [Agent Skills, vue d'ensemble](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview), [bonnes pratiques de rédaction](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [skills dans Claude Code](https://code.claude.com/docs/en/skills), [Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills), [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [anthropics/skills](https://github.com/anthropics/skills) (skill-creator) et [agentskills.io](https://agentskills.io/skill-creation/evaluating-skills).

| Changement | Ce qui l'a motivé |
|---|---|
| Le skill s'appelle `greenskill-analyser` et le fichier `.claude/commands/` a disparu | Claude Code a fusionné les commandes dans les skills : le nom du dossier devient la commande. Un seul fichier répond à la phrase **et** à `/greenskill-analyser` ; `argument-hint` et `$ARGUMENTS` reçoivent la cible. |
| Description réécrite : ce que fait le skill **et** quand l'utiliser, à la troisième personne, avec les mots exacts du défi et des termes C# | La description est le seul texte toujours chargé (environ 100 tokens par skill) et le principal mécanisme de déclenchement ; le modèle a tendance à sous-déclencher. Limite de 1 024 caractères, vérifiée par un test. |
| Règles non négociables en tête de SKILL.md, corps court (moins de 150 lignes), liste à cocher | Le corps n'est lu qu'au déclenchement ; après compaction, seuls les premiers 5 000 tokens d'un skill sont gardés. Les flux complexes gagnent à une liste que le modèle recopie et coche. |
| Une référence par langage, `csharp.md` séparé de `java.md`, et le détecteur indique la section à lire | Divulgation progressive : un fichier non lu ne coûte rien. Un développeur C# ne charge plus les règles Java, et seulement les sections des règles signalées. |
| Scripts pour tout ce qui est déterministe (repérage, mesure, corpus, point d'équilibre), exécutés et non lus | « Solve, don't punt » : un script est plus fiable et moins cher que des tokens générés ; seule sa sortie entre dans le contexte. |
| `--stdin` (fichiers modifiés) et `--code cs` (extrait collé) | Récupération juste à temps avec des identifiants légers (chemins, extrait) plutôt que charger le projet. |
| Évaluations écrites (`evals/evals.json`) : 4 cas avec assertions, 20 requêtes de déclenchement dont 10 quasi-homonymes | Format d'agentskills.io et de skill-creator. Les assertions vérifiables sans IA tournent dans les tests du dépôt. |
| Un seul skill plutôt que plusieurs | Le défi en autorise plusieurs, mais aucune source ne recommande de découper ; chaque skill de plus consomme le budget de la liste des skills, et le découpage par langage se fait déjà dans les références. |
| Précision mesurée sur un échantillon, puis détecteur corrigé et remesuré sur un autre échantillon | Les guides insistent sur l'évaluation avant la documentation ; un faux positif coûte une lecture de fenêtre, donc des tokens. |

## Ce qui n'est pas vérifié

- **Aucun chiffre C# mesuré** : le SDK .NET n'est pas installé sur la machine de l'équipe. Les gains C# de `references/csharp.md` sont des ordres de grandeur connus, à mesurer avec BenchmarkDotNet.
- Les requêtes de déclenchement d'`evals/evals.json` n'ont pas été jouées sur plusieurs modèles cette nuit.
- La précision est mesurée par des agents, pas par des développeurs ; les échantillons sont petits (marge d'erreur de l'ordre de ±10 points pour 60 signalements).
- Les facteurs d'énergie par token sont des hypothèses publiques, présentées en trois scénarios ([references/mesure.md](references/mesure.md)).

## Contenu

```
greenskill-analyser/
  SKILL.md        instructions pour Claude (lues seulement quand le skill sert)
  references/     une référence par langage (csharp, js-ts, react-three, python, java, php, front-assets) + mesure + rapport
  scripts/        scan (détecteur), bench (avant/après), corpus (banc d'essai open source), tokens, breakeven, fixtures
  evals/          cas d'évaluation et requêtes de déclenchement
  examples/       un cas avant/après prêt à mesurer
  demo/           json-server (rapport complet), corpus (résultats, étiquettes de précision), mesures (correctifs mesurés)
  tests/          fixtures volontairement mal codées (extension .txt) ; les tests Vitest sont dans src/features/greenskill
```

Écrit par le sous-groupe GreenSkill de l'équipe 1 of 1's (première version : PR #23), repris et étendu pour coller à l'énoncé de Salvia Développement.
