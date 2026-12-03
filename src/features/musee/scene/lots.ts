import { DoubleSide, InstancedMesh, Matrix4, Quaternion, Vector3, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import type { Pose } from '../decor'
import type { Epoque, Modele } from '../epoques'

// Dessiner le décor : à partir du fichier d'un kit (fait dans Blender) et du plan de decor.ts,
// préparer ce que la carte graphique affichera. Rien ici ne dépend de React ni d'un écran.

// Les fichiers où une époque prend ses modèles : son kit, et parfois un fichier partagé (ce qui flotte dans le ciel).
export const fichierDe = (epoque: Epoque, modele: Modele) => modele.fichier ?? epoque.decor.fichier
export const fichiersDe = (epoque: Epoque) => [...new Set(epoque.decor.modeles.map((modele) => fichierDe(epoque, modele)))]

// La réserve est sombre et n'a presque pas de lampes : un modèle de décor y resterait noir.
// Chaque matière rayonne donc un peu de sa propre couleur, comme une maquette éclairée dans sa vitrine.
// Les ombres cuites dans Blender (la couleur par sommet) assombrissent aussi cette lumière : le relief reste lisible.
// Ce qui brillait déjà (lampes, écrans, voyants) brille plus fort, assez pour rayonner en qualité haute.
// `gain` : par combien multiplier ce qui brille déjà. Le décor, vu de loin, est doublé ; le mobilier, vu de près
// (l'embarcation est sous les yeux du visiteur), garde la force choisie dans Blender, sinon il brûle au blanc.
export function eclairer(matiere: MeshStandardMaterial, gain = 2) {
  if (matiere.userData.eclairee) return
  matiere.userData.eclairee = true
  matiere.metalness = Math.min(matiere.metalness, 0.5)
  matiere.envMapIntensity = gain > 1 ? 2.4 : 1.3
  if (matiere.emissive.getHex() === 0) {
    matiere.emissive.copy(matiere.color)
    matiere.emissiveIntensity = gain > 1 ? 0.5 : 0.35
  } else {
    // On garde les écarts voulus dans Blender (une lampe brille plus qu'un voyant).
    matiere.emissiveIntensity = Math.min(3.2, matiere.emissiveIntensity * gain)
  }
  matiere.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      #ifdef USE_COLOR
        totalEmissiveRadiance *= vColor.rgb;
      #endif`,
    )
  }
}

// Un lot : toutes les copies d'un morceau de modèle (une matière), dessinées en un seul appel.
// `local` : la place du morceau dans son modèle.
export type Lot = { dessin: InstancedMesh; local: Matrix4; poses: Pose[]; vol: boolean }

const MATRICE = new Matrix4()
const PLACE = new Vector3()
const TOUR = new Quaternion()
const TAILLE = new Vector3()
const DEBOUT = new Vector3(0, 1, 0)
const A_PLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)

// Ce qui flotte monte et descend de soixante centimètres, et fait un tour sur lui-même en une bonne minute.
const HOULE = 0.6

// Écrit dans un lot la place de chacune de ses copies. `t` : l'heure en secondes, pour ce qui flotte.
export function placer({ dessin, local, poses, vol }: Lot, t: number) {
  poses.forEach((pose, i) => {
    PLACE.copy(pose.position)
    let cap = pose.rotationY
    if (vol) {
      // Chacun à son rythme : le rang de la copie décale sa houle.
      PLACE.y += Math.sin(t * 0.35 + i * 1.7) * HOULE
      cap += t * 0.08
    }
    MATRICE.compose(PLACE, TOUR.setFromAxisAngle(DEBOUT, cap), TAILLE.setScalar(pose.echelle)).multiply(local)
    dessin.setMatrixAt(i, MATRICE)
  })
  dessin.instanceMatrix.needsUpdate = true
}

// Les lots d'un fichier de kit pour les poses données. Un même modèle revient plusieurs fois le long de la voie :
// on le dessine par instances, un appel de dessin par matière du modèle, quel que soit le nombre de copies.
// Les modèles du fichier portent un nom en « prop_ » ; une pose dont le modèle n'y est pas est ignorée.
export function lotsDe(scene: Object3D, poses: Pose[]): Lot[] {
  const sources = new Map<string, Object3D>()
  scene.updateMatrixWorld(true)
  scene.traverse((objet) => {
    if (objet.name.startsWith('prop_') && !sources.has(objet.name)) sources.set(objet.name, objet)
    const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
    if (matiere?.isMeshStandardMaterial) eclairer(matiere)
  })
  const lots: Lot[] = []
  for (const [nom, source] of sources) {
    const copies = poses.filter((pose) => pose.modele === nom)
    if (copies.length === 0) continue
    // Dans le fichier, les modèles sont rangés côte à côte : on oublie cette place-là pour ne garder que celle du plan.
    const versLeModele = source.matrixWorld.clone().invert()
    source.traverse((objet) => {
      const morceau = objet as Mesh
      if (!morceau.isMesh) return
      const dessin = new InstancedMesh(morceau.geometry, morceau.material, copies.length)
      const lot = { dessin, local: versLeModele.clone().multiply(morceau.matrixWorld), poses: copies, vol: copies[0].vol }
      placer(lot, 0)
      // Ce qui flotte bouge sans cesse : on ne cherche pas à savoir s'il est dans le champ.
      if (lot.vol) dessin.frustumCulled = false
      else dessin.computeBoundingSphere()
      lots.push(lot)
    })
  }
  return lots
}

// Dessine un modèle du fichier (une ou plusieurs matières) autant de fois qu'il y a de matrices : un appel de dessin
// par matière. Pour ce qui ne bouge pas et dont la place est connue d'avance : rails, traverses, socles, portiques.
export function instances(source: Object3D, matrices: Matrix4[]): InstancedMesh[] {
  source.updateWorldMatrix(true, true)
  const versLeModele = source.matrixWorld.clone().invert()
  const dessins: InstancedMesh[] = []
  source.traverse((objet) => {
    const morceau = objet as Mesh
    if (!morceau.isMesh) return
    const local = versLeModele.clone().multiply(morceau.matrixWorld)
    const dessin = new InstancedMesh(morceau.geometry, morceau.material, matrices.length)
    matrices.forEach((matrice, i) => dessin.setMatrixAt(i, MATRICE.multiplyMatrices(matrice, local)))
    dessin.instanceMatrix.needsUpdate = true
    if (matrices.length > 0) dessin.computeBoundingSphere()
    dessins.push(dessin)
  })
  return dessins
}

// Éclaire toutes les matières d'un fichier de modèles, une fois.
export function eclairerTout(scene: Object3D, gain = 2) {
  scene.traverse((objet) => {
    const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
    if (!matiere?.isMeshStandardMaterial) return
    eclairer(matiere, gain)
    // Vu de près, le moindre joint entre deux pièces d'un modèle laisse voir à travers : on dessine les deux faces.
    if (gain <= 1) matiere.side = DoubleSide
  })
}

// Une flaque de lumière sous chaque modèle posé : un disque à plat, juste au-dessus du sol, à la mesure du modèle.
export function placerFlaques(flaques: InstancedMesh, auSol: Pose[]) {
  auSol.forEach((pose, i) => {
    PLACE.copy(pose.position)
    PLACE.y += 0.03
    flaques.setMatrixAt(i, MATRICE.compose(PLACE, A_PLAT, TAILLE.setScalar(5.2 * pose.echelle)))
  })
  flaques.instanceMatrix.needsUpdate = true
}
