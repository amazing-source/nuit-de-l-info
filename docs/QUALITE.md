# La chaîne qualité (défi Toyota « Développez façon TPS »)

## Ce qui tourne

| Quand | Quoi | Fichier |
|---|---|---|
| Chaque PR | `build` : `npm ci` puis types et build | `.github/workflows/ci.yml` |
| Chaque PR | `dependency-review` : refuse une dépendance vulnérable | `.github/workflows/ci.yml` |
| Chaque PR | **Quality Gate SonarCloud** : tests avec couverture, analyse de la PR, échec si le gate est rouge | `.github/workflows/quality-gate.yml` |
| Chaque push sur `main` | L'usine qualité de Toyota : tests, SonarCloud, Trivy, régularité des commits | `.github/workflows/appeler-tps-challenge.yml` (**imposé, ne jamais le modifier** : il est vérifié par empreinte et toute modification disqualifie) |

La protection de `main` exige `build` et **Quality Gate SonarCloud**, sans contournement possible : une PR dont le gate est rouge ne peut pas être fusionnée (condition 3 du règlement).

Le gate des PR utilise le paramétrage imposé par Toyota (`quality_factory/sonar.py` de leur dépôt) : mêmes sources, leur liste d'exclusions et aucune à nous, même chemin de couverture. Une PR est donc jugée comme le sera `main` après la fusion. Ce qu'il exige sur le code nouveau : couverture ≥ 80 %, duplication ≤ 3 %, notes A, points sensibles relus.

## L'alerte acceptée

SonarCloud signale une faille sur le fichier d'appel imposé : `githubactions:S7637`, « Use full commit SHA hash », parce qu'il appelle `quality.yml@v1` au lieu d'un SHA. On ne peut pas la corriger sans modifier ce fichier, ce qui disqualifie. Elle est donc marquée **acceptée** dans SonarCloud, avec cette raison en commentaire, par le workflow manuel `accepter-alerte-imposee.yml` (décision de Dilan, nuit du 3 au 4 décembre). Les équipes notées A au classement ont fait de même.

Toutes nos autres actions sont épinglées sur un SHA complet, avec la version en commentaire : garder cette règle pour toute nouvelle action, sinon la même alerte revient.

## Si le gate bloque une PR

1. Ouvrir le lien SonarCloud du check : il dit quelle condition est rouge.
2. Couverture : ajouter les tests du code nouveau. Problème signalé : le corriger.
3. En dernier recours seulement (panne de SonarCloud) : un administrateur retire le check de la règle « Protection de main » (Settings → Rules), fusionne, puis le remet.
