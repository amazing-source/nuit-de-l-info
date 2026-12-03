import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { Box3, Vector3, type Mesh, type MeshStandardMaterial } from 'three'

// Les modèles compressés avec Draco sont décodés par le site lui-même
// (public/vendor/draco, copié du paquet three) : aucune requête vers un autre serveur.
useGLTF.setDecoderPath(`${import.meta.env.BASE_URL}vendor/draco/`)

// Un vrai modèle 3D à la place d'une sculpture dessinée par le code.
// Il est centré et ramené à la taille des autres sculptures.
export default function Maquette({ url, rotation = [0, 0, 0] }: { url: string; rotation?: [number, number, number] }) {
  const { scene } = useGLTF(url)
  const { echelle, centre } = useMemo(() => {
    // La réserve est sombre : un métal poli n'y reflète presque rien. On le rend un peu plus mat et plus sensible à l'éclairage.
    scene.traverse((objet) => {
      const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
      if (!matiere?.isMeshStandardMaterial) return
      matiere.metalness = Math.min(matiere.metalness, 0.55)
      matiere.roughness = Math.max(matiere.roughness, 0.35)
      matiere.envMapIntensity = 2.2
    })
    // Sa plus grande dimension remplit presque la sphère de verre (rayon 1,29 à cette échelle).
    const boite = new Box3().setFromObject(scene)
    const taille = boite.getSize(new Vector3())
    return { echelle: 2.3 / Math.max(taille.x, taille.y, taille.z), centre: boite.getCenter(new Vector3()) }
  }, [scene])
  return (
    <group rotation={rotation} scale={echelle}>
      <primitive object={scene} position={[-centre.x, -centre.y, -centre.z]} />
    </group>
  )
}
