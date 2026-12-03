import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AdditiveBlending, CircleGeometry, Color, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type InstancedMesh, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import ErrorBoundary from '../../../components/ErrorBoundary'
import { useQuality } from '../../../lib/quality'
import { anneeA } from '../data/stops'
import { planDuDecor, tronconDe } from '../decor'
import { EPOQUES, type Epoque } from '../epoques'
import { gallery } from '../trajet'
import { droiteA, poseA } from '../voie'
import { prng, textures } from './commun'

// Le décor de chaque époque : un kit de modèles fait dans Blender (un fichier .glb par kit),
// dont les modèles sont posés de part et d'autre de la voie selon le plan de decor.ts.
// Seules les époques proches du visiteur sont chargées et affichées.

// Combien d'années avant et après une époque son décor reste affiché.
const MARGE = 4.5

export default function Decors() {
  const [proches, setProches] = useState('')
  const vues = useRef('')
  useFrame(() => {
    const annee = anneeA(gallery.focus)
    const cles = EPOQUES.filter((epoque) => annee >= epoque.debut - MARGE && annee <= epoque.fin + MARGE)
      .map((epoque) => epoque.cle)
      .join(' ')
    if (cles !== vues.current) {
      vues.current = cles
      setProches(cles)
    }
  })
  return (
    <>
      {EPOQUES.filter((epoque) => proches.split(' ').includes(epoque.cle)).map((epoque) => (
        // Un kit absent ou illisible ne doit rien casser : l'époque reste simplement sans décor.
        <ErrorBoundary key={epoque.cle} fallback={null}>
          <Suspense fallback={null}>
            <Kit epoque={epoque} />
          </Suspense>
        </ErrorBoundary>
      ))}
      {/* Les lueurs couvrent beaucoup d'écran : on ne dessine que celles des époques proches. */}
      {EPOQUES.filter((epoque) => proches.split(' ').includes(epoque.cle)).map((epoque) => (
        <Lueurs key={epoque.cle} epoque={epoque} />
      ))}
    </>
  )
}

// La réserve est sombre et n'a presque pas de lampes : un modèle de décor y resterait noir.
// Chaque matière rayonne donc un peu de sa propre couleur, comme une maquette éclairée dans sa vitrine.
// Les ombres cuites dans Blender (la couleur par sommet) assombrissent aussi cette lumière : le relief reste lisible.
// Ce qui brillait déjà (lampes, écrans, voyants) brille plus fort, assez pour rayonner en qualité haute.
function eclairer(matiere: MeshStandardMaterial) {
  if (matiere.userData.eclairee) return
  matiere.userData.eclairee = true
  matiere.metalness = Math.min(matiere.metalness, 0.5)
  matiere.envMapIntensity = 2.4
  if (matiere.emissive.getHex() === 0) {
    matiere.emissive.copy(matiere.color)
    matiere.emissiveIntensity = 0.5
  } else {
    // On garde les écarts voulus dans Blender (une lampe brille plus qu'un voyant), en doublant le tout.
    matiere.emissiveIntensity = Math.min(3.2, matiere.emissiveIntensity * 2)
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

const HALO = new CircleGeometry(1, 32)
const A_PLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)

function Kit({ epoque }: { epoque: Epoque }) {
  const tier = useQuality((s) => s.tier)
  const { scene } = useGLTF(epoque.decor.fichier)
  const halos = useRef<InstancedMesh>(null)

  const { auSol, enVol } = useMemo(() => {
    const sources = new Map<string, Object3D>()
    scene.traverse((objet) => {
      if (objet.name.startsWith('prop_') && !sources.has(objet.name)) sources.set(objet.name, objet)
      const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
      if (matiere?.isMeshStandardMaterial) eclairer(matiere)
    })
    const poses = planDuDecor(epoque, tier === 'low' ? 0.5 : 1)
    const copies = poses.flatMap((pose) => {
      const source = sources.get(pose.modele)
      if (!source) return []
      // Une copie partage la forme et les matières de l'original : elle ne coûte presque rien en mémoire.
      const objet = source.clone()
      objet.position.copy(pose.position)
      objet.rotation.set(0, pose.rotationY, 0)
      objet.scale.setScalar(pose.echelle)
      return [{ objet, pose }]
    })
    return { auSol: copies.filter(({ pose }) => !pose.vol), enVol: copies.filter(({ pose }) => pose.vol) }
  }, [scene, epoque, tier])

  // Une flaque de lumière sous chaque modèle posé, à la couleur de l'époque : il ne flotte pas dans le noir.
  useLayoutEffect(() => {
    const mesh = halos.current
    if (!mesh) return
    const matrice = new Matrix4()
    const echelle = new Vector3()
    const place = new Vector3()
    auSol.forEach(({ pose }, i) => {
      place.copy(pose.position)
      place.y += 0.03
      mesh.setMatrixAt(i, matrice.compose(place, A_PLAT, echelle.setScalar(5.2 * pose.echelle)))
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [auSol])

  const flaque = useMemo(
    () => new MeshBasicMaterial({ map: textures().radial, color: epoque.accent, transparent: true, opacity: 0.38, blending: AdditiveBlending, depthWrite: false }),
    [epoque],
  )
  useEffect(() => () => flaque.dispose(), [flaque])

  // Ce qui flotte monte et descend doucement, chacun à son rythme.
  useFrame((state) => {
    if (useQuality.getState().paused) return
    const t = state.clock.elapsedTime
    enVol.forEach(({ objet, pose }, i) => {
      objet.position.y = pose.position.y + Math.sin(t * 0.35 + i * 1.7) * 0.6
      objet.rotation.y = pose.rotationY + t * 0.08
    })
  })

  return (
    <>
      {[...auSol, ...enVol].map(({ objet }) => (
        <primitive key={objet.uuid} object={objet} />
      ))}
      <instancedMesh ref={halos} args={[HALO, flaque, auSol.length]} frustumCulled={false} />
    </>
  )
}

// De grandes lueurs dans le ciel de chaque époque, à ses deux couleurs : une aurore lointaine, sans brouillard.
function Lueurs({ epoque }: { epoque: Epoque }) {
  const tier = useQuality((s) => s.tier)
  const { lueurs, matieres } = useMemo(() => {
    const random = prng(epoque.fin * 13)
    const [debut, fin] = tronconDe(epoque)
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    const matieres = [epoque.accent, epoque.second].map(
      (couleur) =>
        new MeshBasicMaterial({ map: textures().radial, color: new Color(couleur), transparent: true, opacity: 0.085, blending: AdditiveBlending, depthWrite: false, fog: false }),
    )
    const total = tier === 'low' ? 5 : 10
    const lueurs = Array.from({ length: total }, (_, i) => {
      const d = debut + ((i + random()) / total) * (fin - debut)
      poseA(d, position, direction)
      droiteA(d, droite)
      const cote = i % 2 === 0 ? -1 : 1
      const place = position.clone().addScaledVector(droite, cote * (30 + random() * 26))
      place.y = position.y + 4 + random() * 24
      // Chaque lueur fait face à la voie.
      return { place, cap: Math.atan2(position.x - place.x, position.z - place.z), taille: 34 + random() * 30, matiere: matieres[i % 2] }
    })
    return { lueurs, matieres }
  }, [epoque, tier])
  useEffect(() => () => matieres.forEach((matiere) => matiere.dispose()), [matieres])
  return (
    <>
      {lueurs.map(({ place, cap, taille, matiere }, i) => (
        <mesh key={i} position={place} rotation-y={cap} scale={taille} material={matiere} renderOrder={-1}>
          <planeGeometry />
        </mesh>
      ))}
    </>
  )
}
