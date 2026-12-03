# Organisation de la nuit (9 personnes)

## Les règles officielles (nuitdelinfo.com, lues le 3 décembre)

Il n'existe pas de « règlement » unique : les règles sont dans la section « Règles du jeu » de l'accueil, la FAQ et les fiches des défis.

- Début **16 h 39**, fin **8 h 01** : « au lever du Soleil, les développements sont figés ». Le sujet national est révélé au coucher du soleil, en plénière, sur tous les sites en même temps.
- Le projet « doit obligatoirement se présenter sous la forme d'un site/application web, site qui sera visité par le jury ». Il doit être « déposé sur le site pérenne », et tout outil spécifique doit être « accessible à distance ». Pour nous : la production Vercel (`main`) **et** la base Supabase doivent rester en ligne au moins une semaine après la nuit.
- Les jurys jugent le vendredi matin, « pendant que les étudiants dorment », et ont **une semaine** pour rendre leurs résultats.
- L'inscription aux défis et le dépôt des rendus ouvrent à 16 h 39, sur la plateforme officielle (espace d'équipe, connexion requise). **5 défis maximum**, à choisir « avant une heure impartie » qui n'est pas publiée : la surveiller dès 16 h 39.
- « Un défi n'est pas un développement qui remplace le sujet principal » : chaque défi s'intègre au projet national.
- Chaque défi est jugé « selon ses propres modalités » (type de rendu, documents, logiciels) : lire **toute** la partie « Éléments attendus » de chaque défi choisi, visible seulement à partir de 16 h 39.
- Indiquer les coordonnées de l'équipe (nom, e-mail, adresse) au dépôt, sinon pas de lot.
- Équipe : au moins 2 personnes, plafond fixé par chaque site (2 à 99 pour le site MIAGE de Nanterre). Travail sur un site ouvert par un campus, jamais depuis chez soi.
- Outils de développement libres. Aucune règle nationale publique sur le code préparé à l'avance, la licence ou l'IA. En revanche, une fiche de défi renvoie aux « règles officielles de l'édition 2026 » sur l'IA : elles seront sans doute données ce soir, à lire avant de coder.
- Pièges vus dans les fiches de défis 2026 : « Re-bienvenue au PHP » interdit le JavaScript ; « Conforme by design » pénalise un site qui annonce « aucun cookie » mais charge une police Google ou une vidéo YouTube (notre starter n'en charge aucune) ; « curl-moi ça » exige une réponse différente selon le client, donc pas d'hébergement purement statique (il faudrait une fonction Vercel, voir docs/BACKEND.md).
- 33 défis en 2026. Deux nous intéressent déjà :
  - **Capgemini, « Casse-site »** : un casse-briques où les briques peuvent être le site lui-même. « Une seule règle : nous voulons casser quelque chose. » Jugé sur l'originalité, l'exécution, les mécaniques et le fun, avec une présentation de 5 minutes devant au moins 2 examinateurs.
  - **Decathlon Digital, « Description Produit Caméléon »** : une fiche produit dont l'interface, le ton et les fonctions s'adaptent au produit (d'une paire de chaussettes à un vélo gravel Van Rysel). JSON de départ fourni (dépôt `Weamix/nuit_info_2026_decathlon_smart_description`), à intégrer « de la manière la plus naturelle possible » au sujet national. « Faites-nous rêver ! »
- Autres défis compatibles avec notre stack, à lire à 16 h 39 : accessibilité (CGI, « All in sur l'expérience utilisateur »), éco-conception (« Débranchez le serveur ! », « GreenSkill », « EROOM »), design (« Des designs pro dans votre appli »).

## Ce que les éditions précédentes laissent prévoir

Les sujets nationaux viennent d'une association, sont posés sous forme de question, et demandent une application web **ludique et pédagogique** pour le grand public :

- **2025** : « Le Village Numérique Résistant : comment les établissements scolaires peuvent tenir tête aux Big Tech ? » (collectif NIRD, image du village d'Astérix). Une appli qui montre une école réduisant ses dépendances « de manière progressive, réaliste et motivante », pour élèves, profs, familles et collectivités.
- **2024** : « Et si l'océan était un corps humain ? » (Race for Water). Contraintes : intégrable dans le site du partenaire, paysage sur grand écran **et** portrait sur téléphone via un QR code, sons fournis sur Discord.
- **2023** : « Faire face au changement climatique : le vrai du faux ».

Donc, pour ce soir : un thème social ou écologique, un public large, très probablement le téléphone, et peut-être des contraintes d'intégration ou des médias fournis. Notre starter tient déjà le mobile et le mode sobre.

Ce qui a marché pour les équipes primées en 2025 :

- **Un seul site** qui répond au sujet et contient chaque défi comme une page ou un easter egg (Dev'ier, 2e chez Capgemini : roman visuel, quiz, visualiseur audio, Snake caché).
- **Le fun et l'originalité d'abord** chez Capgemini (2025 : « Visualisation Audio », jugé sur l'inventivité, le fonctionnement et le fun, 5 minutes devant 2 examinateurs, comme Casse-site ce soir).
- **Un parcours par niveaux** chez Decathlon (2025 : posture sportive ; une équipe a fait quiz de profil, puis conseils illustrés, puis lien vers les produits).
- **Un historique Git propre** : un jury l'a écrit, il « pourrait faire la différence entre deux projets ».
- **Un README** qui dit où se trouve chaque défi dans le site.

## Rôles proposés (à confirmer à 17 h selon le sujet)

| Rôle | Nb | Responsabilités |
|---|---|---|
| **Intégrateur** (proposé : Dilan) | 1 | `main`, les fichiers partagés, la relecture des PR sensibles, le déploiement, l'arbitrage technique |
| **Direction artistique** | 1 | palette, typo, langage de mouvement, cohérence entre pistes, réglages Leva, moodboard (docs/DESIGN.md) |
| **Sujet national** | 2 | le produit principal, celui que tous les défis viennent enrichir |
| **Casse-site (Capgemini)** | 2 | mécaniques, sensations de jeu (impact, son, tremblement), présentation de 5 min |
| **Caméléon (Decathlon)** | 1 | fiche produit adaptative, intégrée au sujet national |
| **3D et assets** | 1 | Blender headless, modèles IA, compression, au service de toutes les pistes |
| **Qualité et livrables** | 1 | accessibilité, éco-conception, tests sur plusieurs machines, rapport, captures, vidéo, dépôt des livrables à l'heure |

Les défis supplémentaires (accessibilité, éco-conception…) sont portés par la personne « Qualité et livrables » avec la piste concernée : ils se jouent surtout sur la qualité de ce qu'on fait déjà.

## Déroulé

| Heure | Quoi |
|---|---|
| 16 h 39 | Sujet révélé. Tout le monde lit le sujet **et** la liste des défis. |
| 16 h 55 | Tour de table : chacun propose une idée en 1 minute. Vote. |
| 17 h 15 | Choix du concept et des défis (5 max), inscription immédiate. Rôles confirmés. |
| 17 h 30 | Direction artistique fixée en 15 min (2 références de docs/DESIGN.md, palette, typo). Découpage en issues. |
| 17 h 45 → 21 h | **Sprint 1 : tout le parcours de bout en bout**, même moche. Déployé. |
| 21 h | Point d'étape, 10 min : démo de `main` en production. |
| 21 h → 1 h | **Sprint 2 : les fonctionnalités, la 3D, les assets.** Point à 23 h. |
| 1 h | Point d'étape. Plus aucune nouvelle grosse idée après ce point. |
| 1 h → 5 h | **Sprint 3 : finitions** (sensations, transitions, son), performance (docs/PERF.md), accessibilité. Point à 3 h. |
| 5 h | **Gel des fonctionnalités** : seulement des corrections. |
| 5 h → 6 h 30 | Livrables de chaque défi, tests sur 3 ordinateurs et 1 téléphone, Lighthouse et EcoIndex. |
| 6 h 30 | **Gel du code.** Dernier déploiement vérifié à la main. |
| 7 h → 7 h 45 | Dépôt des livrables sur le site, **sans attendre la dernière minute**. |
| 8 h 01 | Fin. |

Pauses : chacun prend au moins une vraie pause de 30 minutes entre 1 h et 5 h, en décalé, pour qu'aucune piste ne reste vide.

## Communication

- Un salon par piste, plus un salon `#general` pour les annonces (fichiers partagés, fusions importantes, points d'étape).
- On annonce **avant** de toucher un fichier partagé (`App.tsx`, `src/components/`, `src/lib/`, `package.json`).
- Bloqué depuis plus de 20 minutes : on le dit. C'est la règle qui sauve le plus de temps.

## Livrables (checklist commune, complétée par la fiche de chaque défi)

- [ ] URL publique (production : https://nuit-de-l-info-tau.vercel.app) qui marche sur un ordinateur inconnu et sur un téléphone
- [ ] Coordonnées de l'équipe (nom, e-mail, adresse) saisies au dépôt
- [ ] README : où trouver chaque défi dans le site (lien direct par défi)
- [ ] Lien du dépôt GitHub, README à jour (équipe, concept, lancement, crédits des assets)
- [ ] Pour chaque défi : le format exact demandé (rapport, vidéo, captures, formulaire)
- [ ] Crédits et licences des modèles, sons et images (docs/ASSETS-3D.md)
- [ ] Mode sobre démontrable (`?tier=low`) pour les défis d'éco-conception et d'accessibilité
