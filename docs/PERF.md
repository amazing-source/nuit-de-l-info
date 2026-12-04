# Performance sans sacrifier le look

Principe : on enlève le gaspillage, pas le style. Les sites primés (Bruno Simon, Aether 1 à 60 i/s sur un iPhone SE) sont rapides **parce qu'ils trichent intelligemment**, pas parce qu'ils sont dépouillés. Recherche du 3 décembre 2026, sources en lien.

## Déjà en place dans le starter

- 3 niveaux de qualité (`src/lib/quality.ts`) : estimation au démarrage, puis `PerformanceMonitor` qui baisse d'un cran si les FPS chutent. `?tier=low|medium|high` pour forcer.
- Densité de pixels plafonnée : 1 en low, 1,5 en medium, 2 en high (un téléphone en DPR 3 dessine 9 fois plus de pixels).
- Rendu à la demande en low ou en pause, **arrêt complet quand la scène sort de l'écran**.
- three.js dans un chunk à part, chargé après le texte ; physique (Rapier, ~850 Ko gzip) et post-traitement (~40 Ko) chargés **seulement** aux niveaux qui les utilisent.
- Éclairage par `Lightformer` : studio procédural, aucune image HDR à télécharger.
- Bouton pause (WCAG 2.2.2) et respect de `prefers-reduced-motion`.
- Repli sur l'affiche si WebGL plante (`ErrorBoundary`).

Mesuré sur le build du 3 décembre : page 138 Ko gzip, cœur 3D 338 Ko, physique 850 Ko (medium et high seulement), effets 41 Ko (high seulement).

## La checklist, par impact

| # | Quoi | Comment | Coût pour le look |
|---|---|---|---|
| 1 | **Cuire l'éclairage** | Cycles calcule lumière et ombres une fois dans des textures, affichées en `MeshBasicMaterial` : les lumières ne coûtent plus rien. `tools/blender/bake.py` le fait (docs/ASSETS-3D.md). Objets mobiles : `MeshMatcapMaterial`. | aucun, c'est ce qui fait le look |
| 2 | **HTML d'abord, 3D ensuite** | le texte et une affiche AVIF forment le premier affichage ; la scène en `lazy()` ; `useGLTF.preload(url)` ; une seule police `woff2` auto-hébergée avec `font-display: swap` | aucun |
| 3 | **Compresser les modèles** | `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 2048 --join-named false` (`--join-named false` si le code cherche des meshes par leur nom) | faible |
| 4 | **Rendre seulement quand il faut** | `frameloop="demand"` + `invalidate()` après chaque changement ; c'est le plus gros gain en éco-conception | aucun |
| 5 | **Moins d'appels de dessin** | meshes statiques fusionnés sur un atlas, `<Instances>`/`InstancedRigidBodies` pour les objets répétés, `BatchedMesh`, `<Detailed>` pour le LOD | aucun |
| 6 | **Post-traitement raisonné** | un seul `<EffectComposer multisampling={0}>`. Bon marché : Vignette, Noise, ChromaticAberration, LUT. Moyen : Bloom `mipmapBlur`, SMAA. Cher : SSAO/N8AO, profondeur de champ, SSR (cuire l'occlusion à la place) | faible |
| 7 | **Ombres** | cuites ; pour un objet mobile : `<ContactShadows frames={1}>` ou `<AccumulativeShadows>` ; en temps réel : une seule lumière directionnelle, carte 1024, `<BakeShadows>` | aucun à faible |
| 8 | **Compiler les shaders avant la première image** | `<Preload all />` ou `await gl.compileAsync(scene, camera)` derrière l'écran de chargement : pas de saccade au premier mouvement | aucun |
| 9 | **Zéro allocation dans `useFrame`** | `const v = new Vector3()` au niveau du module, muter les refs, jamais de `setState` à chaque image, basculer `visible` au lieu de démonter | aucun |
| 10 | **Raycasting rapide** | `<Bvh firstHitOnly>` (three-mesh-bvh) ou `meshBounds` pour les formes simples | aucun |
| 11 | **Surdessin** | `alphaTest` plutôt que `transparent`, pas de grands plans transparents, `depthWrite={false}` sur les particules | faible |

À ne pas faire cette nuit : OffscreenCanvas/workers (`@react-three/offscreen` en 0.0.8), WebGPU (voir plus bas), `r3f-perf` (dépend de Drei 9 : utiliser `<StatsGl />`, déjà branché avec `?debug`).

## Budgets

| | Portable, carte graphique intégrée | Téléphone milieu de gamme |
|---|---|---|
| Appels de dessin | ≤ 150 | ≤ 80 |
| Triangles visibles | ≤ 500 000 | ≤ 150 000 |
| Mémoire textures | ≤ 128 Mo | ≤ 64 Mo |
| DPR | ≤ 1,5 (2 si 60 i/s stables) | ≤ 1,5 |
| JS avant la 3D (gzip) | ≤ 80 Ko (nous : 138, à surveiller) | idem |
| Chunk 3D hors physique (gzip) | ≤ 450 Ko | idem |
| GLB + textures | ≤ 2 Mo | ≤ 1,5 Mo |
| Temps par image | 16,7 ms | ≤ 33 ms |
| Premier affichage (LCP) | ≤ 1,5 s | ≤ 2,5 s en 4G |

## Mesurer

- `?debug` : compteur `StatsGl` (FPS, CPU, GPU) ; `gl.info.render.calls` et `.triangles` dans la console.
- [Spector.js](https://github.com/BabylonJS/Spector.js) : capture une image, chaque appel de dessin et chaque shader.
- Chrome DevTools, onglet Performance, CPU ralenti x4 : chercher les longues tâches (compilation de shaders, WASM).
- Lighthouse : LCP et TBT (la compilation des shaders compte dans le TBT).
- [EcoIndex](https://www.ecoindex.fr/comment-ca-marche/) : note = taille du DOM (poids le plus fort), nombre de requêtes, poids de la page, mesurés en Chrome headless (1920 x 1080, attente 3 s, défilement, 3 s). Le GPU n'est pas compté. Une page 3D au DOM léger part avec un avantage ; si la 3D ne se charge qu'au clic, elle sort de la mesure : le présenter honnêtement comme « rien ne se charge que le visiteur n'a pas demandé ».

## WebGPU : non, pas cette nuit

- `postprocessing` ne fonctionne qu'avec le moteur WebGL ([issue #690](https://github.com/pmndrs/postprocessing/issues/690)).
- React Three Fiber 10, qui passe en WebGPU par défaut, est en `10.0.0-alpha.6`.
- Des mesures sur le forum three.js montrent `WebGPURenderer` 2 fois plus lent côté CPU sur les scènes à nombreux meshes ([fil](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)).
- Le jury ouvre le site sur ses propres machines : WebGL 2 est le pari sûr.

## Si la machine du jury est faible

- Le site reste entièrement utilisable sans 3D (affiche + HTML).
- `?tier=low` montre la version sobre : rendu à la demande, pas de physique, pas d'effets.
- Option plus stricte : créer le contexte avec `failIfMajorPerformanceCaveat: true` (refusé en rendu logiciel) ; l'`ErrorBoundary` affiche alors l'affiche.

Sources principales : [docs R3F, performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [pièges R3F](https://r3f.docs.pmnd.rs/advanced/pitfalls), [Utsubo, 100 conseils three.js 2026](https://www.utsubo.com/blog/threejs-best-practices-100-tips), [glTF-Transform CLI](https://gltf-transform.dev/cli), [postprocessing, performance](https://github.com/pmndrs/postprocessing#performance), [Three.js Journey, cuisson](https://threejs-journey.com/lessons/baking-and-exporting-the-scene).
