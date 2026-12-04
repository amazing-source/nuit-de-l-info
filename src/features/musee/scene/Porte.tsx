import { Suspense, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AdditiveBlending, MeshBasicMaterial, ShaderMaterial, Vector3, type Mesh, type MeshStandardMaterial } from 'three'
import ErrorBoundary from '../../../components/ErrorBoundary'
import { D_PORTE, presence, traversee } from '../porte'
import { trajet } from '../trajet'
import { poseA } from '../voie'
import { PAPER, SIGNAL, textures } from './commun'
import { eclairerTout } from './lots'

// La porte du présent, au bout de la voie : un grand anneau de bronze modelé dans Blender (tools/blender/pieces/porte.py),
// que les rails traversent, avec un repère par année de 2006 à 2046. Dans l'anneau, un voile de lumière qui ondule :
// on l'aperçoit de loin, il s'intensifie quand on approche, et il nous avale quand on franchit la porte.
// Tant que le modèle n'est pas arrivé, ou s'il manque, il reste le voile et sa lueur.

const FICHIER = '/models/porte.glb'
// Le centre de l'anneau au-dessus du sol, et le rayon de son ouverture : les mêmes que dans le modèle.
const CENTRE = 2.35
const OUVERTURE = 2.41

// Où se tient la porte, et vers où elle regarde : face à l'embarcation qui arrive.
function place() {
  const position = new Vector3()
  const direction = new Vector3()
  poseA(D_PORTE, position, direction)
  direction.setY(0).normalize()
  return { x: position.x, y: position.y - 0.4, z: position.z, rotationY: Math.atan2(-direction.x, -direction.z) }
}

// Le voile : des ondes qui partent du centre, blanc chaud au cœur, orange au bord. `uForce` le fait monter.
const VOILE = {
  vertex: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragment: `
    uniform float uTemps;
    uniform float uForce;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float angle = atan(p.y, p.x);
      // Deux bras de lumière qui s'enroulent vers le centre : on est aspiré, pas visé.
      float ondes = 0.5 + 0.5 * sin(20.0 * r + angle * 2.0 + uTemps * 2.6 + 0.5 * sin(angle * 3.0 - uTemps * 0.7));
      ondes = ondes * ondes;
      float coeur = 1.0 - smoothstep(0.0, 0.95, r);
      float bord = 1.0 - smoothstep(0.93, 1.0, r);
      // Blanc chaud au centre, orange vers l'anneau ; les ondes éclaircissent leur passage.
      vec3 couleur = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.98, 0.92), clamp(coeur * 1.25 + ondes * 0.3 - 0.08, 0.0, 1.0));
      // Presque opaque partout : ce qui est derrière l'anneau disparaît dans la lumière, les rails y entrent.
      float alpha = bord * mix(0.82, 1.0, coeur) * uForce;
      gl_FragColor = vec4(couleur, alpha);
    }`,
}

function useLumieres() {
  const { radial, vertical } = textures()
  const m = useMemo(
    () => ({
      voile: new ShaderMaterial({
        uniforms: { uTemps: { value: 0 }, uForce: { value: 0 } },
        vertexShader: VOILE.vertex,
        fragmentShader: VOILE.fragment,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
      halo: new MeshBasicMaterial({ map: radial, color: '#ffe9d2', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
      sol: new MeshBasicMaterial({ map: vertical, color: PAPER, transparent: true, blending: AdditiveBlending, depthWrite: false }),
    }),
    [radial, vertical],
  )
  useEffect(() => () => Object.values(m).forEach((matiere) => matiere.dispose()), [m])
  return m
}

// La structure modelée. Ses matières « Lueur » (repères des décennies, fentes, lanternes, horloge) prennent l'orange du musée.
function Structure({ surLueur }: { surLueur: (matiere: MeshStandardMaterial) => void }) {
  const { scene } = useGLTF(FICHIER)
  useEffect(() => {
    eclairerTout(scene, 1)
    scene.traverse((objet) => {
      const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
      if (!matiere?.name?.startsWith('Lueur')) return
      matiere.color.set(SIGNAL)
      matiere.emissive.set(SIGNAL)
      matiere.toneMapped = false
      surLueur(matiere)
    })
  }, [scene, surLueur])
  return <primitive object={scene} />
}

export default function Porte() {
  const ici = useMemo(place, [])
  const m = useLumieres()
  const lueurs = useMemo(() => new Set<MeshStandardMaterial>(), [])
  const surLueur = useMemo(() => (matiere: MeshStandardMaterial) => void lueurs.add(matiere), [lueurs])

  useFrame((etat) => {
    // De loin, presque rien ; dans les dernières stations, le voile est plein ; pendant la traversée, il déborde.
    const force = presence(trajet.d)
    const passage = traversee(trajet.d)
    m.voile.uniforms.uTemps.value = etat.clock.elapsedTime
    m.voile.uniforms.uForce.value = force * (0.9 + 0.1 * passage)
    m.halo.opacity = 0.05 + 0.25 * force + 0.5 * passage
    m.sol.opacity = 0.3 * force
    for (const lueur of lueurs) lueur.emissiveIntensity = 0.4 + 2.2 * force + 1.4 * passage
  })

  return (
    <group position={[ici.x, ici.y, ici.z]} rotation-y={ici.rotationY}>
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <Structure surLueur={surLueur} />
        </Suspense>
      </ErrorBoundary>
      <mesh position={[0, CENTRE, 0]} material={m.voile}>
        <circleGeometry args={[OUVERTURE, 48]} />
      </mesh>
      <mesh position={[0, CENTRE, -0.4]} material={m.halo}>
        <planeGeometry args={[14, 14]} />
      </mesh>
      {/* La lumière de la porte sur le sol, entre les deux quais. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 3.4]} material={m.sol}>
        <planeGeometry args={[2.4, 6.8]} />
      </mesh>
    </group>
  )
}
