# La Salle des jeux : guide du jury

Défi CGI « All in sur l'expérience utilisateur ». Équipe « 1 of 1's » (MIAGE de Nanterre), Nuit de l'Info 2026.

- **Le site** : https://nuit-de-l-info-tau.vercel.app (aussi https://souvenirsdufutur.vercel.app)
- **La salle, en lien direct** : https://nuit-de-l-info-tau.vercel.app/?sansintro&salle
- **Le code** : https://github.com/amazing-source/nuit-de-l-info, dossier `src/features/cgi/`

Notre sujet national est un musée en 3D des réussites de l'Humanité, de 2006 à 2046. À l'entrée, Obscura, une IA un peu obscure, ne comprend jamais tout à fait ce qu'on lui demande. Dans la Salle des jeux, elle se rattrape : elle devient croupière.

**Au casino, la Maison gagne toujours. Ici, elle s'adapte.** Obscura regarde comment vous visitez et vous distribue des cartes d'accessibilité. Chaque carte que vous gardez change tout le musée d'un coup.

## 1. Où trouver la salle, et comment s'en servir

- **Lien direct** : https://nuit-de-l-info-tau.vercel.app/?sansintro&salle. Cliquez sur « Entrer » à la fin du chargement, et la salle s'ouvre.
- **Pendant la visite** : la porte « Salle des jeux » est en bas à droite de l'écran, une plaque sombre traversée d'un filet de lumière, comme une porte entrouverte. Le plan du musée a aussi un lien vers la salle.
- **Obscura vous fait signe d'elle-même** quand la visite accroche : trois clics à côté d'un bouton, un bouton martelé, ou un souvenir du futur effacé par le chrono du musée.

La salle est un écran de jeu. Au centre, la table d'Obscura en 3D, modelée dans Blender et éclairée par sa lampe dans le noir du musée. Par-dessus, de vraies cartes et de vrais boutons, en cinq parties, toutes au clavier comme à la souris :

| Partie | Où | Ce qu'on y fait |
|---|---|---|
| **La donne** | au centre, devant la table | Obscura pose trois cartes (sur la table, elles sortent du sabot et se retournent en se posant). Pour chacune : la garder ou se coucher. « Tapis » garde toute la main d'un seul geste. Si elle annonce un bluff, on l'appelle avec le tampon « Bluff ! » posé sur la carte. |
| **Votre jeu** | panneau de gauche | Les cartes gardées (sur la table, elles glissent en éventail vers le visiteur). Chacune se retire d'un clic. |
| **La roulette de l'empathie** | panneau de droite | La roue de la table tourne et la bille tombe sur une pièce du musée, un dé tire une déficience visuelle. On passe vingt secondes devant cette pièce avec les yeux d'un autre visiteur, puis la salle pose une question. |
| **Cartes sur table** | tiroir | Tout ce qu'Obscura a compté, ce qu'elle a appris de chacun de vos choix, et la cote de chacune des dix cartes. |
| **La caisse** | tiroir | Un ticket de caisse emporte vos réglages sur un autre appareil, sans compte ni serveur. |

Les deux tiroirs s'ouvrent depuis la barre du haut et se referment par leur bouton « Fermer » ou par Échap. Sur la table, les jetons suivent votre solde et la lampe passe à l'or au jackpot.

Pour voir l'effet tout de suite, gardez « Cartel géant », « Contraste royal » ou « Pleine lumière », puis quittez la salle : tout le musée a changé.

## 2. La mécanique casino, et ce qu'elle apporte

Un panneau de réglages d'accessibilité, presque personne ne l'ouvre. Une main de cartes, si : on la regarde, on essaie une carte, on la garde ou on la rend. Chaque élément du casino a un rôle.

- **La donne** présente les adaptations trois par trois au lieu d'une liste de cases à cocher. La main s'adapte à ce qu'Obscura a remarqué pendant la visite.
- **Le bluff** est l'exploration de l'IA, dite honnêtement. Parmi des cartes pour lesquelles elle a un indice, Obscura en glisse une pour laquelle elle n'en a aucun, et elle le dit. Appeler le bluff lui fait étaler ses raisons.
- **La cote** affichée sur chaque carte (« Cote d'Obscura ») est la vraie probabilité que l'IA la tire.
- **Le tapis (all-in)** garde toute la main d'un seul geste, pour les visiteurs à qui chaque clic coûte.
- **La roulette de l'empathie** : les cases de la roue sont les pièces du musée, et le dé choisit entre vision floue, vision sans couleurs, vision tunnel et cataracte. Pendant vingt secondes, on voit la pièce comme un autre visiteur la voit.
- **Les jetons** récompensent ce qu'on apprend et ne débloquent rien : toutes les adaptations sont offertes tout de suite, quel que soit le solde. Le compteur le dit : « Avantage de la Maison : 0 % ».
- **Le ticket de caisse** transporte vos réglages sur un autre appareil, par un simple lien (`/?ticket=…`).

Aucun argent réel, aucune mise perdue. Les jetons ne s'échangent contre rien.

**Les dix cartes**, réparties en cinq familles, une par couleur du jeu :

| Famille | Carte | Ce qu'elle change dans tout le musée |
|---|---|---|
| ♠ Lecture | Cartel géant | Tous les textes du musée 25 % plus grands. |
| ♠ Lecture | Lecture facile | Une police sans fioritures, des lettres, des mots et des lignes plus espacés. |
| ♦ Vue | Contraste royal | Un contraste renforcé dans toutes les salles. |
| ♦ Vue | Pleine lumière | Les cartels en texte sombre sur fond clair. |
| ♣ Mouvement | Visite lente | Les animations et le temps du musée en pause. |
| ♣ Mouvement | Salle calme | Le mode sobre : une scène allégée, un décor atténué. |
| ♣ Mouvement | Temps suspendu | Le chrono du musée arrêté : plus aucun souvenir ne s'efface. |
| ♥ Navigation | Grandes portes | Des boutons, des liens et un curseur plus grands, plus faciles à viser. |
| ♥ Navigation | Fil d'Ariane | Un cadre épais autour de ce qui a le focus du clavier, et tous les liens soulignés. |
| ★ Écoute | Audioguide | Lecture à voix haute du texte sélectionné, ou de ce qui prend le focus. |

## 3. Comment l'IA intervient

Obscura est un **bandit contextuel**, un algorithme d'apprentissage par renforcement, écrit en TypeScript dans `src/features/cgi/croupier.ts`. Il tourne entièrement dans le navigateur : pas d'API, pas de clé, pas de dépendance ajoutée.

- **Ce qu'elle observe (le contexte)** : neuf signaux comptés pendant la visite. Ce sont les clics à côté d'un bouton, les boutons martelés, les zooms, les appuis sur Tab, les lectures longues et les sélections de texte. S'y ajoutent les souvenirs effacés par le chrono et deux réglages de l'appareil (« moins d'animations », « plus de contraste »). Ce sont des comptes, jamais du contenu. Rien ne quitte le navigateur : sa mémoire reste dans le stockage local.
- **Comment elle choisit (les actions)** : chaque carte reçoit un score. Le score additionne une part d'exploration (0,15), la préférence apprise pour cette carte, et ce que les signaux en disent. Chaque signal est saturé (x / (x + k)), car au-delà de quelques événements il n'en dit pas plus. Un softmax (température 0,45) change les scores en cotes, et la donne est tirée sans remise.
- **Comment elle apprend (la récompense)** : garder une carte la renforce, se coucher ou la retirer l'affaiblit (taux d'apprentissage 0,6, préférence bornée entre −2,5 et +2,5).
- **Quand elle bluffe** : si une carte arrive sans indice suffisant (poids sous 0,15), c'est un bluff, et elle l'annonce.
- **Elle s'explique** : « Cartes sur table » montre les comptes, ce qu'elle a appris de chaque choix, et la table des cotes des dix cartes.

Pourquoi pas un grand modèle de langage ? Ces signaux touchent au handicap. Un algorithme local répond tout de suite, ne coûte rien, marche hors ligne, se lit en entier, et ne fait sortir aucune donnée de l'appareil.

## 4. Les références casino en plus

1. **La porte « Salle des jeux »** et sa croupière, Obscura.
2. **La table de jeu en 3D**, modelée dans Blender : le tapis et son bourrelet de cuir, la roulette (cuve, rotor, cases, bille), les jetons, le sabot, la lampe et les cartes. Sa devise est imprimée comme sur une vraie table : « Aucune mise · toutes les cartes sont offertes · la Maison s'adapte toujours ».
3. **Les couleurs du jeu** deviennent les familles d'adaptations : ♠ Lecture, ♦ Vue, ♣ Mouvement, ♥ Navigation, plus une cinquième couleur, ★ Écoute.
4. **Les mains de poker** : Paire (+10 jetons), Brelan (+15), Double paire (+25), et la **Quinte royale**, une carte de chaque famille, qui déclenche le **jackpot** (+100, avec son effet et son son).
5. **Le sabot**, d'où sortent les cartes de la table : « Le sabot est vide », « Le sabot est remis à zéro : j'ai tout oublié de vous ».
6. **Les annonces de la croupière** : « Faites vos jeux », « Rien ne va plus ».
7. **Se coucher, faire tapis, appeler un bluff** : le vocabulaire du poker, chacun avec son effet.
8. **Les cotes affichées** sur chaque carte, comme à une table de jeu.
9. **Les jetons** et le compteur « Avantage de la Maison : 0 % ».
10. **La roulette**, dont les cases sont les pièces du musée et qui joue la gamme des années du musée en tournant, et **le dé**.
11. **La caisse** et son **ticket**, qui emporte vos réglages ailleurs.
12. **Les sons**, tous synthétisés dans le navigateur : la porte, la donne, garder, se coucher, le bluff, le jackpot, la roulette.

## 5. Lancer le projet

- **En ligne** : https://nuit-de-l-info-tau.vercel.app, salle directe : https://nuit-de-l-info-tau.vercel.app/?sansintro&salle
- **En local** (Node 22 ou plus) :

```bash
git clone https://github.com/amazing-source/nuit-de-l-info.git
cd nuit-de-l-info
npm ci
npm run dev   # puis http://localhost:5173/?salle
```

- **Les tests de la salle** : `npx vitest run src/features/cgi` (104 tests : l'IA, les signaux, la mémoire, le ticket, les vues, les tiroirs, la table en 3D).

La salle elle-même suit les règles d'accessibilité qu'elle propose : focus visible sur tous les fonds, tout au clavier, liens explicites, champs étiquetés, erreurs écrites en clair et liées à leur champ, un lien d'évitement qui déplace le focus, des tiroirs qui prennent le focus et le rendent en se fermant. La table en 3D est décorative, cachée aux lecteurs d'écran : tout ce qu'elle montre est écrit dans la page. Elle respecte le son, la pause, le réglage « moins d'animations » et le niveau de qualité du musée : en qualité basse, la table est dessinée en CSS, sans deuxième scène 3D. Elle ne coûte rien tant qu'elle reste fermée : la salle se charge à part, à l'ouverture (environ 14 ko de script et 6 ko de styles, compressés), puis la table en 3D (4 ko de script et un modèle de 640 ko, compressé en Draco).

L'idée de départ, les dix cartes, le score du bandit, la roulette de l'empathie et le ticket de caisse viennent de Loubna, de notre équipe (pull request #25). La salle a ensuite été reconstruite dans le musée (pull request #77), puis transformée en écran de jeu autour d'une table modelée dans Blender.
