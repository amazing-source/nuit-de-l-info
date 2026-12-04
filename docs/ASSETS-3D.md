# Assets 3D : Blender en ligne de commande, modèles IA, compression

## Quel outil pour quel asset

| Besoin | Outil | Pourquoi |
|---|---|---|
| Objets stylisés, décors, formes géométriques, kits de pièces | **Blender headless** piloté par un script Python écrit par l'IA | précis, léger, reproductible, éclairage cuit |
| **Un** objet réel reconnaissable (un vélo précis, un casque…) | **Modèle IA** à partir d'une photo, puis nettoyage dans Blender headless | Blender sans yeux ne sait pas reproduire un produit précis ; l'IA oui, mais en brut |
| Modèles existants, textures, HDRI | voir « Modèles existants » ci-dessous | CC0 d'abord : rien à créditer, rien d'interdit |
| Interface 2D animée | CSS, GSAP, Motion | pas besoin de 3D pour tout |

Astuce qui change tout : faire **rendre une image PNG d'aperçu** par Blender, puis demander à l'IA de la regarder avant de continuer. Sans ça, elle place les formes à l'aveugle.

## Modèles existants : où chercher (vérifié le 3 décembre)

**Règle du dépôt public : on ne commite que des fichiers CC0, ou CC-BY avec leur crédit.** Beaucoup de sites « gratuits » autorisent l'usage dans un projet mais **interdisent de partager le fichier brut**, et un dépôt public le partage : Fab (y compris Megascans, gratuit depuis novembre 2026), Sketchfab « Standard », Mixamo, Sonniss, Pixabay, et les kits Quaternius sous licence QAL. Ceux-là, on ne les utilise pas.

| Source | Style | Licence | Compte ? | Quand l'utiliser |
|---|---|---|---|---|
| [Smithsonian Open Access 3D](https://3d.si.edu) | **vrais scans d'objets de musée** | CC0 seulement si l'objet est marqué CC0 (pas « Usage conditions apply ») | non | le sujet « musée » : de vraies pièces de collection. Scans lourds : `gltf-transform optimize` + `simplify` |
| [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | engins spatiaux, planètes (GLB) | libre, **citer « NASA »**, logo NASA interdit | non | salle espace, futur |
| [Poly Haven](https://polyhaven.com/models) | réaliste, scanné, 1k à 8k | CC0 | non, API sans clé | objets « héros » réalistes, HDRI |
| [Kenney](https://kenney.nl/assets) | low-poly stylisé, un seul style | CC0 | non | scène stylisée cohérente, vite |
| [KayKit](https://kaylousberg.itch.io) | low-poly mignon, une texture par pack | CC0 (version gratuite) | non | packs qui se mélangent bien |
| [OS3A](https://opensource3dassets.com) | ~990 GLB, une collection = un style | CC0 | non | compléter Kenney et KayKit |
| [Poly Pizza](https://poly.pizza) | low-poly, auteurs variés | CC0 ou CC-BY 3.0 selon le modèle | non | trouver **un** objet précis ; rester sur un seul auteur |
| [ambientCG](https://ambientcg.com) | matériaux, HDRI | CC0 | non, API sans clé | textures et éclairage |
| [Kenney audio](https://kenney.nl/assets?q=audio) | impacts, interface, sons numériques | CC0 | non | sons du jeu et de l'interface |

- **Ne pas mélanger les styles** : un musée réaliste (Smithsonian, Poly Haven) **ou** stylisé (Kenney, KayKit), pas les deux dans la même salle.
- `<Environment preset="…">` de Drei charge ses HDRI depuis un CDN « pas fait pour la production » : télécharger le HDR 1k sur Poly Haven et le mettre dans `public/textures/`.
- Les modèles d'exemple de three.js et de Khronos ne sont **pas** tous libres (Soldier vient de Mixamo, DamagedHelmet est non commercial, Duck sous licence SCEA).
- API utilisables en ligne de commande par un agent : Poly Haven (`https://api.polyhaven.com/assets?t=models`, puis `/files/<id>`, avec un User-Agent à nous), ambientCG (`https://ambientcg.com/api/v3/assets?type=hdri&include=downloads`), OS3A (liste JSON sur GitHub).

### Candidats déjà repérés pour les défis connus (non téléchargés, licences à revérifier sur la page)

Decathlon fournit deux produits dans son JSON (dépôt `Weamix/nuit_info_2026_decathlon_smart_description`) : les chaussettes RS 100 (4 coloris) et le vélo gravel Van Rysel GRVL AF beige (#DECDBB), avec 40 photos (les lier, ne pas les commiter : pas de licence) et des codes couleur pour teinter les modèles.

| Objet | Candidat | Licence et crédit |
|---|---|---|
| Vélo gravel (simple) | [« Bicycle » par jeremy](https://poly.pizza/m/axc03j3xKfz) | CC BY 3.0, « Bicycle by jeremy, via Poly Pizza » |
| Vélo (plus détaillé, roues séparées) | [« Ultra Low Poly Bicycles » par MechanicalOnion](https://sketchfab.com/3d-models/ultra-low-poly-bicycles-set-of-3-fca3293dcac3417ebce7625f5261275c) | CC BY 4.0, compte Sketchfab requis |
| Chaussettes | [« Socks » par MiniPoly](https://poly.pizza/m/hcfzStK2HR) | CC BY 3.0 |
| Chaussure de course | [« Trainer » par jeremy](https://poly.pizza/m/cs7k_ENAZjQ) | CC BY 3.0 |
| Balle de tennis | [« Tennis ball » par jeremy](https://poly.pizza/m/4GfrdEiEmkb) | CC BY 3.0 |
| Tente, sac à dos, gourde | Quaternius sur Poly Pizza ([tente](https://poly.pizza/m/5Q7qIrfDxA), [sac](https://poly.pizza/m/vF7TuXCPDH), [gourde](https://poly.pizza/m/KpxDpidn1Z)) | CC0 |
| Sons Casse-site | Kenney [Impact Sounds](https://kenney.nl/assets/impact-sounds), [Interface Sounds](https://kenney.nl/assets/interface-sounds), [Digital Audio](https://kenney.nl/assets/digital-audio), [Particle Pack](https://kenney.nl/assets/particle-pack) | CC0 |

Les modèles de jeremy forment un ensemble cohérent (un seul auteur, un seul crédit). Éviter les chaussures de Sketchfab : ce sont presque toutes des marques (Nike, Adidas…).

## Blender headless (vérifié le 3 décembre sur Blender 5.2.3 LTS, Windows)

Le script `tools/blender/bake.py` cuit l'éclairage d'une scène dans des textures, remplace les matériaux par un matériau « unlit » (`KHR_materials_unlit`, donc `MeshBasicMaterial` côté three.js) et exporte un GLB.

```bash
# Chemin Windows par défaut ; sur macOS : /Applications/Blender.app/Contents/MacOS/Blender
BLENDER="C:/Program Files/Blender Foundation/Blender 5.2/blender.exe"

# 1. Une scène Blender (ses lumières sont utilisées)
"$BLENDER" -b scene.blend --factory-startup --python-exit-code 1 -P tools/blender/bake.py -- --out public/models/scene.glb --compress meshopt

# 2. Un modèle .glb (par exemple généré par IA). Sans lumière, un soleil et un ciel sont ajoutés.
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/blender/bake.py -- --in modele.glb --out public/models/modele.glb --clean --decimate 0.5 --compress meshopt
```

Options : `--res 1024` (taille des textures cuites), `--samples 64` (16 = granuleux, **128 pour une texture propre**), `--device CPU|ONEAPI|CUDA|OPTIX|HIP` (réglé pour la session seulement), `--compress none|draco|meshopt`, `--clean` (fusionne les sommets en double, supprime les morceaux isolés), `--decimate 0.5` (garde la moitié des polygones).

Testé : scène `.blend` avec sa lumière (0,9 s au total en 256 px) et `.glb` sans lumière avec nettoyage et réduction (1,2 s). La texture cuite contient bien l'ombre portée. Estimation : environ 35 s pour un objet simple en 1024 px et 128 échantillons sur CPU.

Toujours passer `--factory-startup` (les préférences de chacun ne sont pas touchées) et `--python-exit-code 1` (une erreur Python fait échouer la commande au lieu de passer inaperçue).

### Pièges de l'API Blender 5.x (les IA se trompent souvent ici)

Chacun vérifié sur Blender 5.2.3 :

| Ancien appel (échoue) | Appel actuel |
|---|---|
| `render.engine = 'BLENDER_EEVEE_NEXT'` | `'BLENDER_EEVEE'` ou `'CYCLES'` |
| prises du Principled BSDF `Emission`, `Specular`, `Subsurface`, `Transmission`, `Clearcoat`, `Sheen` | `Emission Color`, `Specular IOR Level`, `Subsurface Weight`, `Transmission Weight`, `Coat Weight`, `Sheen Weight` |
| `node_group.inputs.new(...)` | `node_group.interface.new_socket(name=, in_out=, socket_type=)` |
| passer un dictionnaire de contexte à un opérateur | `with bpy.context.temp_override(...):` |
| `mesh.use_auto_smooth` | `bpy.ops.object.shade_smooth_by_angle(angle=...)` |
| `export_scene.obj`, `export_mesh.stl`, Collada | `wm.obj_export`, `wm.stl_export` (Collada a disparu) |
| `scene.node_tree`, `sequence_editor.sequences`, `import bgl`, `scene.eevee.use_ssr` | `scene.compositing_node_group`, `.strips`, supprimés |
| option glTF `export_colors` | `export_vertex_color` ; `export_image_format` vaut `AUTO`, `JPEG`, `WEBP` ou `NONE` |
| `uv.smart_project(angle_limit=66)` | la valeur est en **radians** : `math.radians(66)` (sinon plafonnée sans prévenir) |
| `Material.use_nodes = True` | inutile : un nouveau matériau a déjà son arbre de nœuds (avertissement, suppression prévue en 6.0) |

Après avoir appliqué un modifier « geometry nodes », un emplacement de matériau vide peut apparaître : `bpy.ops.object.material_slot_remove_unused()`. La cuisson exige un nœud Image Texture **actif** dans chaque matériau de l'objet.

### Blender MCP ?

[blender-mcp](https://github.com/ahujasid/blender-mcp) exige Blender ouvert avec l'add-on, dont le serveur exécute du Python sans authentification. Inutile pour du traitement en ligne de commande ; à éviter sur un réseau partagé.

## Modèles générés par IA : attention aux licences (dépôt public)

| Outil | Licence de la sortie (offre gratuite) | Verdict |
|---|---|---|
| [Meshy](https://www.meshy.ai) | CC BY 4.0, usage commercial permis **avec attribution** | OK, créditer « Meshy » dans le README |
| [TRELLIS.2](https://huggingface.co/spaces/microsoft/TRELLIS.2) (Microsoft, via l'espace Hugging Face) | MIT (code et poids) | OK, le plus propre ; ne tourne pas en local sans GPU NVIDIA de 24 Go |
| Hunyuan3D (Tencent) | la licence **exclut l'Union européenne**, le Royaume-Uni et la Corée du Sud | **À éviter** (nous sommes en France) |
| Tripo | pages contradictoires (CC BY 4.0 / « pas d'usage commercial en gratuit ») | non validé |
| Hyper3D Rodin | page de licence incomplète | non validé |

Chaîne hybride :
1. Générer le modèle (Meshy ou TRELLIS.2) à partir d'une photo détourée.
2. `bake.py --in modele.glb --clean --decimate 0.5` (nettoie, réduit, cuit l'éclairage).
3. Si les textures d'origine doivent être conservées plutôt que recuites : `npx @gltf-transform/cli optimize`.
4. Dans React Three Fiber : `const { scene } = useGLTF('/models/modele.glb')`.

Pièces fines et ajourées (rayons, chaîne de vélo) : point faible probable de l'IA. Modèle IA pour le cadre et roues procédurales dans Blender peut donner un meilleur résultat (non testé).

## Compression (glTF-Transform, déjà installé)

```bash
# Le réglage par défaut recommandé
npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 2048

# Le code cherche des meshes par leur nom (clic, animation) ? Empêcher la fusion :
npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --join-named false

# Voir ce que contient un fichier (poids, textures, extensions)
npx @gltf-transform/cli inspect out.glb
```

- **Meshopt** se décode bien plus vite que Draco (décodeur de 7,6 Ko contre 75 Ko) ; Draco donne parfois un fichier plus petit.
- **KTX2** (`--texture-compress ktx2`) divise la mémoire GPU par 4, mais exige l'outil `ktx` de KTX-Software (4.4 ou plus) installé à part, et un transcodeur de 260 Ko côté navigateur. Utile seulement si beaucoup de grandes textures ; sinon WebP.
- `useGLTF` charge par défaut le décodeur Draco depuis un CDN Google ; avec Meshopt, rien à télécharger.

## Crédits

Tout asset externe (modèle, texture, son, police) est listé ici avec sa source et sa licence avant la fin de la nuit.

| Asset | Source | Licence |
|---|---|---|
| `public/models/ingenuity.glb`, `public/models/webb.glb` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | libre d'usage, crédit « NASA » (affiché sur les cartels et à la sortie) |
| `public/audio/weltraum.mp3` | « Weltraum », Träne, *Space Ambient EP* (2005), [archive.org](https://archive.org/details/trane-space-ambient) | CC0 1.0 (domaine public), licence lue sur la fiche archive.org le 3 décembre 2026 |
| `public/vendor/draco/` | décodeur Draco, copié du paquet `three` 0.187 | Apache 2.0 |
| Police Fraunces | paquet `@fontsource-variable/fraunces` | SIL Open Font License 1.1 |
| Tous les autres modèles de `public/models/` | faits par l'équipe dans Blender, par script | à nous |
| Bruitages (roulement, souffle, tic, carillon) | synthétisés dans le navigateur, `src/features/musee/sfx.ts` | à nous |
