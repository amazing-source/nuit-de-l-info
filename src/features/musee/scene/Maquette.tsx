import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import type { Group, Material, Mesh, MeshStandardMaterial } from 'three'
import { cadrer } from './cadrage'

// Les modèles compressés avec Draco sont décodés par le site lui-même
// (public/vendor/draco, copié du paquet three) : aucune requête vers un autre serveur.
useGLTF.setDecoderPath(`${import.meta.env.BASE_URL}vendor/draco/`)

// Un vrai modèle 3D (fait dans Blender, ou publié par la NASA) à la place d'une sculpture dessinée par le code.
// Il est centré tel qu'on le voit (penché, et sous tous les angles où il pivote) et ramené à la taille de la sphère (voir cadrage.ts).
// `body` : la matière d'une sculpture classique. Le modèle copie son opacité, pour s'effacer comme les autres souvenirs.
// `incline` : penche le modèle vers le visiteur (pour une maquette posée sur un socle large, qu'on regarde d'en haut).
// `tourne` : il pivote alors lentement sur son propre axe, tant que `live` est vrai.
type Props = {
  url: string
  rotation?: [number, number, number]
  body?: Material
  incline?: number
  tourne?: number
  live?: { current: boolean }
}

export default function Maquette({ url, rotation = [0, 0, 0], body, incline = 0, tourne = 0, live }: Props) {
  const pivot = useRef<Group>(null)
  const { scene } = useGLTF(url)
  const [rx, ry, rz] = rotation
  const { echelle, centre, decalage, matieres } = useMemo(() => {
    const matieres = new Set<MeshStandardMaterial>()
    scene.traverse((objet) => {
      const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
      if (matiere?.isMeshStandardMaterial) matieres.add(matiere)
    })
    // La réserve est sombre : un métal poli n'y reflète presque rien. On le rend un peu plus mat et plus sensible à l'éclairage.
    for (const matiere of matieres) {
      matiere.metalness = Math.min(matiere.metalness, 0.55)
      matiere.roughness = Math.max(matiere.roughness, 0.35)
      matiere.envMapIntensity = 2.2
    }
    return { ...cadrer(scene, { incline, rotation: [rx, ry, rz], tourne }), matieres: [...matieres] }
  }, [scene, incline, tourne, rx, ry, rz])

  // Un souvenir du futur se troue grain par grain quand sa netteté baisse (voir Exhibit).
  const fragile = Boolean(body?.alphaHash)
  useEffect(() => {
    for (const matiere of matieres) {
      matiere.alphaHash = fragile
      matiere.needsUpdate = true
    }
  }, [matieres, fragile])
  useFrame((_, delta) => {
    if (tourne && pivot.current && live?.current) pivot.current.rotation.y += Math.min(delta, 0.1) * tourne
    if (!body || !fragile) return
    // Un modèle détaillé supporte mal d'être troué trop tôt : il reste entier tant que le souvenir est assez net,
    // puis se défait de plus en plus vite.
    const opacite = Math.min(1, body.opacity / 0.62)
    for (const matiere of matieres) matiere.opacity = opacite
  })

  return (
    <group position={decalage} rotation-x={incline}>
      <group ref={pivot}>
        <group rotation={rotation} scale={echelle}>
          <primitive object={scene} position={[-centre.x, -centre.y, -centre.z]} />
        </group>
      </group>
    </group>
  )
}
