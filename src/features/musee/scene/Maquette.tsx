import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Box3, Vector3, type Group, type Material, type Mesh, type MeshStandardMaterial } from 'three'

// Les modèles compressés avec Draco sont décodés par le site lui-même
// (public/vendor/draco, copié du paquet three) : aucune requête vers un autre serveur.
useGLTF.setDecoderPath(`${import.meta.env.BASE_URL}vendor/draco/`)

// Un vrai modèle 3D (fait dans Blender, ou publié par la NASA) à la place d'une sculpture dessinée par le code.
// Il est centré et ramené à la taille des autres sculptures.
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
  const { echelle, centre, matieres } = useMemo(() => {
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
    // Le modèle remplit presque la sphère de verre (rayon 1,29 à cette échelle) : sa plus grande dimension
    // pour un objet allongé, sa diagonale pour un objet trapu, dont les coins dépasseraient sinon.
    const boite = new Box3().setFromObject(scene)
    const taille = boite.getSize(new Vector3())
    const echelle = Math.min(2.3 / Math.max(taille.x, taille.y, taille.z), 1.27 / (taille.length() / 2))
    return { echelle, centre: boite.getCenter(new Vector3()), matieres: [...matieres] }
  }, [scene])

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
    <group rotation-x={incline}>
      <group ref={pivot}>
        <group rotation={rotation} scale={echelle}>
          <primitive object={scene} position={[-centre.x, -centre.y, -centre.z]} />
        </group>
      </group>
    </group>
  )
}
