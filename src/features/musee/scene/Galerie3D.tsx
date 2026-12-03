import Stage from '../../../components/Stage'
import Reserve from './Reserve'

// Point d'entrée du chunk 3D du musée (chargé en lazy() par Musee.tsx).
// Stage apporte la qualité adaptative, la pause et le plafond de densité de pixels.
export default function Galerie3D() {
  return (
    <Stage>
      <Reserve />
    </Stage>
  )
}
