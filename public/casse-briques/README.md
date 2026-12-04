# Casse-site · ANOMALIE 2046

En 2046, IRIS détecte une faille dans les archives du musée. En guidant une sphère d’énergie temporelle à travers les éléments corrompus de la page, le joueur libère les souvenirs de l’exposition. Chaque partie utilise les cibles présentes dans la zone visible.

## Lancer la démo

Depuis le dossier qui contient `casse-site` :

```bash
python3 -m http.server 8000 --directory casse-site
```

Ouvrez [http://localhost:8000](http://localhost:8000), cliquez sur **Chrono Rail 3D** ou **Rail classique**, puis **Mode classique · Lancer** pour démarrer la synchronisation de trois secondes. **Passer l’intro** permet de viser immédiatement et **Lancer maintenant** interrompt le compte à rebours. Le mode classique fonctionne aussi en ouvrant directement `index.html` et ne charge aucune ressource distante.

| Action | Commande |
| --- | --- |
| Déplacer la plateforme | Souris, glissement tactile, flèches gauche et droite |
| Lancer ou relancer | Bouton de lancement, puis Espace ou toucher le terrain après la perte d’une vie |
| Mettre en pause ou reprendre | Bouton dédié ou P |
| Ramener les sphères au dispositif | R ou bouton Rappel, une fois six fragments libérés |
| Couper le son | Bouton Son |
| Recommencer | Depuis la pause ou l’écran de fin |
| Revenir au musée | Échap ou Quitter |

Les impacts consécutifs multiplient le score. Après six fragments, le **rappel temporel** ramène toutes les sphères au-dessus du dispositif et les relance. La charge est consommée à l’usage. Les souvenirs nommés sont consultables dans **Archives retrouvées** depuis la pause ou l’écran de fin. Toutes les quatre destructions, une capsule tombe vers la plateforme. Attrapez-la pour obtenir, dans l’ordre, la multiballe, une plateforme élargie, un ralentissement ou une balle qui traverse les cibles. Les trois derniers effets durent dix secondes de jeu. Une vie est décomptée quand la dernière balle sort du terrain.

## Chrono Rail 3D

Dans le hall, **Chrono Rail 3D** ouvre le voyage continu de 2006 à 2046. Le sas permet de choisir le contrôle classique ou Neural. Le tutoriel garde la caméra au départ. Une fois le voyage commencé, la caméra avance même en attente d’un tir, sans destruction et à zéro vie. À zéro vie, le mode secours divise les points des impacts suivants par deux. **Pause** ou **P** immobilise le rail. Dans **Réglages**, choisissez la vitesse (0,75×, 1× ou 1,35×) et la qualité graphique, y compris en cours de voyage. Le rythme normal correspond à environ 2 min 17 s à 60 images/s.

Le rail suit une courbe continue dans un tunnel WebGL. La caméra et les cartels partagent une projection perspective. Le DOM porte toujours les vrais graphèmes destructibles et la sphère reste dans le plan de jeu local à l’écran. La visée projette à nouveau les cibles au fil du tir. Elle partage avec la balle le calcul de collision avec les faces mobiles. La prédiction est limitée à 2,5 s, à deux rebonds et aux cibles déjà chargées. La vitesse utilisée pour la visée chargée correspond à la charge au moment de la prévisualisation.

Le catalogue comporte 24 archives. Les années sans archive ont un repère chronologique destructible, avec des inventions imaginées signalées explicitement comme des fictions. Le bilan compte les archives touchées, les inventions rencontrées, les titres entièrement détruits, le meilleur combo et le score. Le catalogue complet reste consultable au terminus, avec les sources des faits historiques.

Le décor réutilise un tronçon de tunnel et quelques maillages. Les titres sont montés à l’approche et retirés après le passage. Le mode **Auto** limite la résolution et abaisse progressivement le coût graphique lorsque la cadence baisse. Le mode **Économie** réduit la résolution et la fréquence du décor. Sur un moteur WebGL logiciel, **Auto** utilise les fragments Canvas 2D et conserve la scène 3D. La cadence du plan de jeu reste indépendante du plafond de rendu du décor. Sans WebGL, le voyage et les cibles projetées restent jouables sur un fond fixe. **Rail classique** et **Arcade** restent disponibles dans le hall.

### Intégrer le mode continu

Chargez `casse-site.js` et `casse-site.css`, puis `chrono-rail.js` et `chrono-rail.css`. Le moteur de base fonctionne sans les fichiers Chrono.

```js
const voyage = window.ChronoRail3D.create();
window.CasseSite.start({ chrono: voyage });
```

Instanciez un nouveau voyage à chaque lancement depuis votre propre bouton. L’API du moteur permet de quitter ou de réinitialiser la session. L’événement `cs:session` indique `detail.mode === 'chrono'`. Pour un diagnostic local, `voyage.performance()` renvoie le nombre d’intervalles observés et la cadence moyenne du navigateur pendant le déplacement. Cette mesure inclut le jeu, la projection DOM et le rendu, et ne distingue pas le coût de la webcam. Essai local sous Chromium/SwiftShader, à 1280 × 800 en Auto sans webcam : 21,2 FPS en moyenne sur 81 intervalles. Aucun GPU matériel n’a été mesuré.

Les transitions continues de [teamLab Borderless](https://www.teamlab.art/e/tokyo/), les compositions WebGL présentées par [Awwwards](https://assets.awwwards.com/awards/gallery/2023/07/HOT-RIGHT-NOW-BOOK-2023.pdf#page=39) et les particules de [Returnal](https://blog.playstation.com/?p=353670) ont orienté le tunnel, les rubans et les effets.

## Traverser le musée de 2006 à 2046

**Rail classique** ouvre un voyage en six périodes : 2006–2010, 2011–2015, 2016–2020, 2021–2026, 2027–2035 et 2036–2046. Le chronomètre d’une période avance pendant le jeu. Le passage suivant se déclenche à la fin du temps imparti ou lorsque toutes les cibles de la période ont été brisées. Les périodes laissent 22 à 29 secondes de jeu actif. La pause, le tutoriel, la perte de suivi Neural et l’attente d’un tir arrêtent le chronomètre.

La caméra avance lentement le long des cibles puis accélère dans le couloir vers la galerie suivante. À l’arrivée, la sphère revient au dispositif et le joueur choisit son nouveau tir. Le score, les vies, les pouvoirs actifs et le journal traversent les périodes. Arriver au dernier terminus avec des vies restantes termine le voyage et affiche le nombre de souvenirs sauvés.

Le plan du hall permet aussi de visiter librement les galeries au défilement. **Arcade** ouvre le mode « Casser la salle visible » du prototype sans chronomètre de rail. Pour casser l’image du gyroscope en arcade, dépliez d’abord **Vue d’archive** dans le cartel du hall.

- `demo.js` dessine l’architecture, les rails, les socles, les objets et les écrans en WebGL. Les maillages sont générés localement en un passage de rendu. La résolution est plafonnée. Le décor ne se redessine qu’au mouvement, au redimensionnement ou pendant une transition lumineuse.
- `index.html` porte les années, titres, cartels et liens. Le moteur mesure les rectangles des graphèmes et blocs du DOM. Pendant les tirs, seule la caméra du décor se déplace. Les cibles restent dans le plan de jeu et la visée emploie la même collision que la balle. Pendant les changements de salle, la simulation attend la fin du déplacement avant de mesurer les nouvelles cibles.

FEVER illumine la galerie, colore les débris et peut propager un impact à trois cibles voisines sur le rail. Sans WebGL, le parcours garde ses six périodes et utilise le décor fixe et le Canvas 2D. La préférence de mouvement réduit supprime les déplacements animés de caméra.

## Intégrer le module

Copiez `casse-site.css` et `casse-site.js`. Les autres fichiers servent uniquement à la démo. Chargez la feuille de style, puis le script avec `defer`. Reliez le bouton du musée à `window.CasseSite.start()` depuis le code de la page.

```html
<link rel="stylesheet" href="/casse-site/casse-site.css">
<script defer src="/casse-site/casse-site.js"></script>

<button type="button" id="jouer" data-cs-exclude>Casse-site</button>
<h1 data-breakable="letters">La mémoire du futur.</h1>
<article data-breakable="block"
  data-cs-reveal="2046 · Fiction — Le cœur gyroscopique conserve les archives du musée.">
  <h2>Cœur gyroscopique</h2>
  <p>Une invention imaginée pour l’exposition.</p>
</article>
```

```js
document.getElementById('jouer').addEventListener('click', () => {
  if (!window.CasseSite.start()) {
    // Afficher le message de compatibilité prévu par le site.
  }
});
```

| Attribut | Effet |
| --- | --- |
| `data-breakable="letters"` | Une cible par graphème visible. Les espaces sont ignorés. Convient aux titres qui mélangent texte et balises. |
| `data-breakable="block"` | Une cible pour le bloc et son contenu. Convient aux cartes, images et paragraphes. |
| `data-cs-exclude` | Protège le contenu et tous ses descendants. Un bloc englobant une zone protégée est également écarté pour éviter de la masquer lors de la destruction. |
| `data-cs-material="glass\|stone\|metal\|energy"` | Change le matériau, le poids et la profondeur des débris. Valeur facultative. |
| `data-cs-reveal="…"` | Révèle un texte à la première destruction associée à l’élément. Précisez « Réel » ou « Fiction » dans le texte. |

L’API rend trois méthodes disponibles. `start()` ouvre le mode jeu et renvoie `false` si les API nécessaires sont indisponibles. Un second appel pendant une partie garde la partie en cours. `reset()` restaure les cibles et remet la partie à trois vies avec un score nul. `quit()` restaure la page et libère la session. Ces deux dernières méthodes peuvent être appelées hors partie.

Le rendu utilise une couche WebGL à projection perspective pour la sphère, le dispositif et les fragments. Les lettres sont rasterisées à la volée puis brisées en petits volumes. Les collisions restent dans le plan des éléments HTML et les effets lumineux sont composités sur Canvas 2D. Si WebGL ne démarre pas ou perd son contexte, la partie continue en Canvas 2D. La préférence système de réduction des mouvements évite le balayage, les débris 3D et le compte à rebours.

### Activer le rail dans le musée principal

Le moteur accepte les sections du parcours dans leur ordre chronologique :

```html
<section data-cs-stop="2006–2010" data-cs-duration="22">
  <h2 data-breakable="letters">2006–2010</h2>
  <article data-breakable="block">Une archive de la période</article>
</section>
```

```js
window.CasseSite.start({ stops: document.querySelectorAll('[data-cs-stop]') });
```

Visez des sections occupant environ un écran, avec des cibles visibles quand la section s’aligne en haut. `data-cs-stop` nomme la période. `data-cs-duration` règle la durée active, 25 secondes par défaut (8 à 90 autorisées). Un appel à `start()` sans sections ouvre le mode arcade standard. `quit()` restaure la position de départ et `reset()` remet le parcours à la première période.

Pour piloter votre scène 3D, écoutez `cs:session` sur `window`. Son `detail` contient `phase`, `fever` et, en mode rail, `rail` avec `index`, `total`, `position`, `element` et `period`. `position` est une abscisse fractionnaire le long des étapes, avec une origine à zéro. L’événement suit cette position pendant les passages et émet `phase === 'closed'` à la sortie. En React/Vite, passez les éléments déjà montés et ajoutez `stops?: Iterable<HTMLElement>` à votre type d’options si nécessaire. Démontez votre abonné avec le composant de scène.

Le moteur masque les blocs sans les retirer et efface les lettres avec des plages CSS Custom Highlight. La structure, les écouteurs, les états React et les champs du musée sont préservés. La boîte de dialogue modale immobilise les interactions avec l’arrière-plan. À la sortie, le module restitue le focus et la position de défilement, ferme l’audio et arrête sa boucle d’animation.

### Intégration dans le dépôt React/Vite de l’équipe

Le dépôt de l’équipe prévoit des fonctionnalités dans `src/features/`. Placez les deux fichiers sous `src/features/casse-site/` et importez-les dans le composant de la galerie ou dans `src/App.tsx`. Voir le [dépôt de l’équipe](https://github.com/amazing-source/nuit-de-l-info).

```tsx
import { useEffect, useState } from 'react';
import './features/casse-site/casse-site.css';
import './features/casse-site/casse-site.js';

declare global {
  interface Window {
    CasseSite?: { start(options?: { stops?: Iterable<HTMLElement> }): boolean; quit(): void; reset(): void };
  }
}

export function BoutonCasseSite() {
  const [indisponible, setIndisponible] = useState(false);
  useEffect(() => () => window.CasseSite?.quit(), []);

  return (
    <div data-cs-exclude>
      <button type="button" onClick={() => setIndisponible(!window.CasseSite?.start())}>
        Casse-site
      </button>
      {indisponible && <p role="status">Mode indisponible dans ce navigateur.</p>}
    </div>
  );
}
```

Lorsque la galerie change de route, démontez le bouton ou appelez `quit()` avant la transition. Avec un framework qui rend côté serveur, chargez le moteur côté client uniquement. Si votre application anime ou défile via Lenis ou GSAP, suspendez les animations qui déplacent les cibles et le défilement piloté par JavaScript pendant la partie. Les objets internes au canvas React Three Fiber n’ont pas de rectangle HTML individuel. Marquez un élément HTML correspondant à l’objet ou utilisez le canvas lui-même comme bloc destructible.

## Vérifier la démo

1. Lancez une partie et déplacez la plateforme aux flèches, à la souris puis par glissement tactile. Observez le rebond près des bords de la plateforme.
2. Touchez une lettre puis un bloc. Vérifiez le score, les fragments, les révélations et la disparition des seules cibles touchées.
3. Libérez six fragments, activez le rappel et vérifiez que les sphères reviennent au dispositif. Mettez en pause, ouvrez le journal, coupez le son et reprenez. Attrapez les capsules et vérifiez les effets annoncés. Laissez passer trois balles pour obtenir la défaite ou éliminez toutes les cibles de la zone pour gagner.
4. Redimensionnez la fenêtre au milieu d’une partie. Quittez avec Échap après avoir détruit un élément et vérifiez la restitution de la page, du focus et du défilement. Recommencez depuis l’écran de pause puis ouvrez une autre partie pour vérifier le retour à trois vies.

## Limites techniques

Navigateur récent requis avec Canvas 2D, dialog modal, `Intl.Segmenter` et CSS Custom Highlight. Les collisions utilisent les rectangles réellement mesurés dans le DOM, avec une approximation rectangulaire aux coins. Les pseudo-éléments CSS, les contenus dans un iframe ou un Shadow DOM et les silhouettes transparentes ne fournissent pas de cibles individuelles. Gardez les cibles fixes pendant une partie. La géométrie est recalculée au redimensionnement et au chargement de polices. Une nouvelle zone visible peut inclure d’autres cibles, et les capsules en chute sont retirées au redimensionnement. Sur petits écrans, faites défiler le musée avant de lancer une partie pour jouer sur une autre partie de l’exposition.

## Références de conception

- L’éclairage des particules et les hologrammes de Returnal ont inspiré une palette cyan et ambre où la sphère reste identifiable pendant les impacts. [Housemarque](https://blog.playstation.com/?p=353670)
- Les systèmes de destruction de Northlight et de Teardown ont inspiré des matériaux qui se fragmentent et chutent différemment dans la galerie. [Remedy](https://www.remedygames.com/northlight) · [Tuxedo Labs](https://teardowngame.com/faq.html)
- Le rôle du temps dans SUPERHOT et l’exploration interactive du portfolio de Bruno Simon ont orienté le rappel temporel et le choix de garder l’action au sein du musée. [SUPERHOT](https://superhotgame.com/superhot) · [Bruno Simon](https://bruno-simon.com/)

## Sources des archives

- Présentation de l’iPhone en 2007. [Apple](https://www.apple.com/newsroom/2007/01/09Apple-Reinvents-the-Phone-with-iPhone/)
- Atterrissage de Curiosity en 2012. [NASA](https://science.nasa.gov/resource/where-curiosity-landed-on-mars/)

- Approbation de Casgevy aux États-Unis en 2023. [FDA](https://www.fda.gov/news-events/press-announcements/fda-approves-first-gene-therapies-treat-patients-sickle-cell-disease)
- Lancement de la base AlphaFold avec EMBL-EBI en 2021. [Google DeepMind](https://deepmind.google/science/alphafold/)

- Première image du trou noir de M87 en 2019. [Event Horizon Telescope](https://eventhorizontelescope.org/press-release-april-10-2019-astronomers-capture-first-image-black-hole)
- Première image publique de Webb en 2022, autour de l’amas SMACS 0723. [NASA](https://www.nasa.gov/news-release/president-biden-reveals-first-image-from-nasas-webb-telescope/)
- Le cœur gyroscopique, les ateliers partagés, la cinémathèque solaire et l’atlas végétalisé sont fictifs. L’illustration du gyroscope est générée avec ImageGen.

L’illustration est enregistrée dans `assets/gyroscope.webp`. Prompt envoyé à l’outil ImageGen intégré :

> Wide cinematic museum exhibition photograph, one monumental futuristic brushed titanium gyroscope with three nested rings around a small amber-lit core, suspended in a dark blue brutalist gallery, exhibition pedestal, realistic architectural photography, cold blue shadow, restrained warm highlights, horizontal wide framing, readable silhouette, no text, no humans, no logos.

## Interface neurale expérimentale

Depuis la démo servie sur **localhost** ou **HTTPS**, sélectionnez **Mode Neural · Webcam**, puis autorisez la caméra. Le bouton **Classique** coupe immédiatement le flux et rend la main au clavier, à la souris et au tactile. Le score, les vies et les destructions sont conservés. Une perte de suivi prolongée suspend la simulation jusqu’à ce que la main revienne. Les boutons de pause et de sortie restent accessibles.

Mettez la paume face à la caméra. Dans l’aperçu miroir, placez-la à gauche et cliquez sur **Mémoriser la gauche**, puis répétez le geste à droite. Choisissez manuellement gauche ou droite si le mode Auto sélectionne l’autre main. L’indicateur **Bon / Moyen / Perdu** évalue le cadrage et la taille apparente de la main. Le geste détecté est affiché à côté des commandes.

Après la calibration, le simulateur IRIS montre chaque geste avec une main holographique animée. Imite le geste pour passer à l’étape suivante. Pour la visée, oriente l’index jusqu’à ce que la cible ambre s’illumine. Entraîne-toi autant que nécessaire ou choisis **Commencer à jouer** dès la calibration terminée. **Passer le tutoriel** utilise une amplitude de départ standard, réglable avec **Recalibrer**. **Relancer le tutoriel** réouvre le parcours depuis le panneau Neural. Les essais du simulateur ne consomment ni points, ni vies, ni charge de la partie.

| Geste | Action |
| --- | --- |
| Paume ouverte | Déplacer le dispositif. La sensibilité est réglable. |
| Index tendu | Viser avant le tir. Le tracé emploie le moteur de collision du jeu pour afficher le premier contact avec une cible et jusqu’à deux rebonds sur les murs qui le précèdent. Le tracé cyan passe à l’ambre lorsque le poing verrouille la direction. |
| Poing maintenu, puis paume ouverte | Verrouiller la visée, charger puis tirer. La charge augmente brièvement la vitesse du tir. |
| Pincement pouce-index | Consommer six fragments de charge et armer la capture pendant sept secondes. En monoballe, la plateforme retient la sphère au prochain retour, ce qui permet de viser de nouveau. |
| Index et majeur en V | Après dix fragments, activer six secondes de FEVER. Les impacts peuvent détruire deux voisins et le score est doublé. Le prochain chargement devient disponible après quinze secondes. |
| Deux paumes ouvertes | Maintenir une seconde pour mettre en pause. Relâcher puis répéter pour reprendre. |

[MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) estime les 21 articulations et le côté de chaque main. Le module applique ensuite ses propres règles géométriques, son lissage et ses transitions pour déclencher les actions. L’inférence s’exécute dans le navigateur à une fréquence plafonnée qui s’adapte au coût des images.

Le mode classique ne charge aucune ressource distante. Après activation du mode Neural et accord pour la caméra, le navigateur télécharge le module et le WebAssembly versionnés depuis `cdn.jsdelivr.net` et le modèle depuis `storage.googleapis.com`. Ces requêtes servent uniquement à télécharger les fichiers. Le jeu ne transmet ni n’enregistre les images et demande explicitement `audio: false`. Prévoyez l’accès à ces deux origines dans la politique de sécurité du musée si elle en limite le chargement. En cas de refus, d’erreur de chargement ou de flux interrompu, le jeu repasse en mode classique.

### Vérifier le tutoriel

1. Lancez le mode Neural et mémorisez chaque borne avec une paume ouverte dans la moitié correspondante de l’aperçu.
2. Déplacez le dispositif dans le simulateur, inclinez l’index vers la cible ambre, maintenez le poing puis ouvrez la main. Vérifiez le tracé, son verrouillage et le départ de la sphère.
3. Essayez le pincement, le V et les deux paumes, ou passez cette dernière étape. Entraînez-vous librement, puis cliquez sur **Commencer à jouer**.
4. Relancez le tutoriel depuis la partie. Passez-le, reprenez la partie, puis cliquez sur **Classique** et vérifiez que le flux vidéo est coupé.
