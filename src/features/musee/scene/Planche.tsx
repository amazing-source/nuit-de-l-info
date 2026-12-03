import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { MeshStandardMaterial, type Group } from 'three'
import { PIECES, type SculptureKey } from '../data/pieces'
import { INK, PAPER, SIGNAL } from './commun'
import { Poussiere } from './Exhibit'
import { Eclairage } from './Reserve'
import { META, SCULPTURES } from './sculptures'

// Planche-contact des sculptures, pour les régler sans parcourir tout le musée.
// /?planche        → toutes les sculptures, nettes
// /?planche=0.4    → la rangée du bas (souvenirs) à 40 % de netteté, avec sa poussière
const netteteDemandee = Number(new URLSearchParams(window.location.search).get('planche') || '1')
const CLES = Object.keys(SCULPTURES) as SculptureKey[]
const PAR_RANGEE = 6
// Les souvenirs du futur sont montrés à la netteté demandée, les archives toujours nettes.
const estSouvenir = (cle: SculptureKey) => PIECES.some((piece) => piece.sculpture === cle && piece.kind === 'souvenir')

export default function Planche() {
  return (
    <div className="fixed inset-0 bg-ink">
      <Canvas camera={{ position: [0, 0, 13], fov: 35 }} dpr={[1, 2]}>
        <color attach="background" args={[INK]} />
        <Eclairage />
        {CLES.map((cle, i) => (
          <Vignette
            key={cle}
            cle={cle}
            position={[((i % PAR_RANGEE) - (PAR_RANGEE - 1) / 2) * 2.2, 1.35 - Math.floor(i / PAR_RANGEE) * 2.7, 0]}
            nettete={estSouvenir(cle) ? netteteDemandee : 1}
          />
        ))}
      </Canvas>
    </div>
  )
}

function Vignette({ cle, position, nettete }: { cle: SculptureKey; position: [number, number, number]; nettete: number }) {
  const Sculpture = SCULPTURES[cle]
  const ref = useRef<Group>(null)
  const live = useRef(true)
  const fade = useRef(1)
  const anim = useRef({ n: nettete, pop: 0, gone: 1, etat: 'fragile' })
  const m = useMemo(() => {
    const fragile = nettete < 1
    return {
      body: new MeshStandardMaterial({ color: PAPER, roughness: 0.4, metalness: 0.05, alphaHash: fragile, opacity: nettete }),
      accent: new MeshStandardMaterial({ color: SIGNAL, emissive: SIGNAL, emissiveIntensity: 1.1, roughness: 0.45, alphaHash: fragile, opacity: nettete }),
    }
  }, [nettete])
  useEffect(() => () => Object.values(m).forEach((material) => material.dispose()), [m])
  useFrame((_, delta) => {
    if (META[cle].spin && ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * 0.28
  })
  return (
    <group position={position}>
      <group ref={ref}>
        <Suspense fallback={null}>
          <Sculpture body={m.body} accent={m.accent} live={live} fade={fade} />
        </Suspense>
      </group>
      {nettete < 1 && (
        <group position-y={-1.8}>
          <Poussiere count={520} anim={anim} />
        </group>
      )}
    </group>
  )
}
