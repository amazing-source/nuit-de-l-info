import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { MeshStandardMaterial, type Group } from 'three'
import type { SculptureKey } from '../data/pieces'
import { INK, PAPER, SIGNAL } from './commun'
import { Poussiere } from './Exhibit'
import { Eclairage } from './Reserve'
import { META, SCULPTURES } from './sculptures'

// Planche-contact des sculptures, pour les régler sans parcourir tout le musée.
// /?planche        → toutes les sculptures, nettes
// /?planche=0.4    → la rangée du bas (souvenirs) à 40 % de netteté, avec sa poussière
const netteteDemandee = Number(new URLSearchParams(window.location.search).get('planche') || '1')
const CLES = Object.keys(SCULPTURES) as SculptureKey[]

export default function Planche() {
  return (
    <div className="fixed inset-0 bg-ink">
      <Canvas camera={{ position: [0, 0, 13], fov: 35 }} dpr={[1, 2]}>
        <color attach="background" args={[INK]} />
        <Eclairage />
        {CLES.map((cle, i) => (
          <Vignette key={cle} cle={cle} position={[((i % 5) - 2) * 2.35, i < 5 ? 1.35 : -1.35, 0]} nettete={i < 5 ? 1 : netteteDemandee} />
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
        <Sculpture body={m.body} accent={m.accent} live={live} fade={fade} />
      </group>
      {nettete < 1 && (
        <group position-y={-1.8}>
          <Poussiere count={520} anim={anim} />
        </group>
      )}
    </group>
  )
}
