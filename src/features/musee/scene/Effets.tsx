import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

// Qualité haute seulement. Le bloom fait rayonner ce qui est orange et vif (souvenirs ancrés, porte de sortie).
// ToneMapping garde les mêmes couleurs qu'en qualité moyenne, où il n'y a pas de post-traitement.
export default function Effets() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.7} luminanceThreshold={0.95} luminanceSmoothing={0.2} />
      <Vignette darkness={0.55} offset={0.25} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
