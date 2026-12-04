import { useEffect } from 'react'
import { DefaultLoadingManager } from 'three'
import Stage from '../../../components/Stage'
import { useChargement } from '../chargement'
import Reserve from './Reserve'

// L'écran de chargement suit le vrai chargement : ce fichier est arrivé (le code de la scène), puis three.js
// télécharge modèles, décodeur et textures. Quand plus rien n'arrive pendant un moment, c'est prêt.
let calme: ReturnType<typeof setTimeout> | undefined
const attendreLeCalme = (ms: number) => {
  clearTimeout(calme)
  calme = setTimeout(() => useChargement.getState().terminer(), ms)
}
const suivre = (_url: string, charges: number, total: number) => {
  clearTimeout(calme)
  useChargement.getState().progres(charges, total)
}
DefaultLoadingManager.onStart = suivre
DefaultLoadingManager.onProgress = suivre
DefaultLoadingManager.onLoad = () => attendreLeCalme(700)

// Point d'entrée du chunk 3D du musée (chargé en lazy() par Musee.tsx).
// Stage apporte la qualité adaptative, la pause et le plafond de densité de pixels.
export default function Galerie3D() {
  useEffect(() => {
    useChargement.getState().codeCharge()
    // Si rien n'est à télécharger (tout est déjà en cache), le chargement est fini peu après.
    attendreLeCalme(2200)
  }, [])
  return (
    <Stage>
      <Reserve />
    </Stage>
  )
}
