import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { CanvasTexture, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, Quaternion, SRGBColorSpace, Vector3, type Mesh, type PerspectiveCamera, type SpotLight } from 'three'
import Stage from '../../../components/Stage'
import { cardById } from '../cards'
import { CARD_IDS, type CardId } from '../ids'
import { SPIN_MS, still, useWheel } from '../roulette'
import { useGame } from '../store'
import { FACE, paintFace } from './faces'
import { CARD_SCALE, CHIP, cardPose, chipsOf, FELT, framing, onWheel, POCKET, SHOE, TRACK, WHEEL, wheelPose, type Pose } from './layout'

// La table d'Obscura en 3D, derrière les boutons de la salle : décorative (la page dit tout), elle suit le jeu.
// Les cartes données se retournent en se posant, les cartes gardées glissent vers le visiteur, les jetons
// suivent son solde, la roue tourne avec le tirage de roulette.ts, la lampe s'emballe au jackpot.
// Les modèles sont faits dans Blender (tools/blender/pieces/casino.py, gardé hors du dépôt).

useGLTF.setDecoderPath(`${import.meta.env.BASE_URL}vendor/draco/`)
const MODEL = `${import.meta.env.BASE_URL}models/casino.glb`

// La part du chemin qui reste à faire après dt secondes, pour une approche amortie (indépendante des FPS).
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate)

type Kit = Record<'table' | 'cuve' | 'rotor' | 'bille' | 'jeton' | 'sabot' | 'lampe' | 'carte', Object3D>

function useKit(): Kit {
  const { scene } = useGLTF(MODEL)
  return useMemo(() => {
    const take = (name: string) => {
      const found = scene.getObjectByName(name)
      const copy = found ? found.clone() : new Group()
      copy.position.set(0, 0, 0)
      return copy
    }
    return {
      table: take('table'),
      cuve: take('cuve'),
      rotor: take('rotor'),
      bille: take('bille'),
      jeton: take('jeton'),
      sabot: take('sabot'),
      lampe: take('lampe'),
      carte: take('carte'),
    }
  }, [scene])
}

// Les meshes d'un modèle (un par matière).
const meshesOf = (root: Object3D) => {
  const found: Mesh[] = []
  root.traverse((o) => {
    if ((o as Mesh).isMesh) found.push(o as Mesh)
  })
  return found
}
const materialName = (mesh: Mesh) => (Array.isArray(mesh.material) ? '' : mesh.material.name)

// La caméra se recadre quand la toile change de forme : un écran large voit toute la table, un téléphone le centre.
function Camera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const invalidate = useThree((s) => s.invalidate)
  useLayoutEffect(() => {
    const view = framing(width / Math.max(1, height))
    camera.fov = view.fov
    camera.position.set(...view.position)
    camera.lookAt(...view.target)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, width, height, invalidate])
  return null
}

const FLAT = new Quaternion()
const WARM = new Color('#ffe0b0')
const GOLD = new Color('#ffc14d')

// La lampe au-dessus du tapis, un contre-jour orange, et presque rien d'autre : la salle est dans le noir.
function Lights({ kit }: { kit: Kit }) {
  const spot = useRef<SpotLight>(null)
  const target = useMemo(() => new Object3D(), [])
  const glow = useMemo(() => meshesOf(kit.lampe).map((m) => m.material).find((m) => !Array.isArray(m) && m.name === 'Lueur') as MeshStandardMaterial | undefined, [kit])
  useFrame((state) => {
    const light = spot.current
    if (!light) return
    const jackpot = useGame.getState().jackpot
    const pulse = jackpot && !still() ? 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 7) : 1
    light.intensity = jackpot ? 28 + 18 * pulse : 21
    light.color.copy(jackpot ? GOLD : WARM)
    if (glow) glow.emissiveIntensity = jackpot ? 3 + 4 * pulse : 2.5
    if (jackpot && !still()) state.invalidate()
  })
  return (
    <>
      <color attach="background" args={['#0b0a10']} />
      <fog attach="fog" args={['#0b0a10', 3.6, 8]} />
      <ambientLight intensity={0.35} color="#b8aee0" />
      <hemisphereLight args={['#6d5bc0', '#0b0a10', 0.45]} />
      <primitive object={target} position={[0, FELT, 0.05]} />
      <spotLight ref={spot} position={[0, FELT + 1.25, 0.05]} target={target} angle={0.95} penumbra={0.75} decay={1.6} intensity={21} color={WARM} />
      <directionalLight position={[-2.5, 2.2, -3]} intensity={1.6} color="#ff5a1f" />
      <pointLight position={[WHEEL.x, FELT + 0.55, WHEEL.z + 0.2]} intensity={0.9} distance={1.6} color="#8f7cf0" />
    </>
  )
}

// Le mobilier fixe : la table, la cuve de la roulette, le sabot, la lampe, et le sol où la lumière fait une flaque.
function Furniture({ kit }: { kit: Kit }) {
  return (
    <>
      <primitive object={kit.table} />
      <primitive object={kit.cuve} position={[WHEEL.x, FELT, WHEEL.z]} />
      <primitive object={kit.sabot} position={[SHOE.x, FELT, SHOE.z]} rotation={[0, SHOE.yaw, 0]} />
      <primitive object={kit.lampe} position={[0, FELT + 1.3, 0.05]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[6, 48]} />
        <meshStandardMaterial color="#17141f" roughness={0.92} />
      </mesh>
    </>
  )
}

// La roue : le rotor et la bille suivent le tirage. Pendant la pause du musée, ou si l'appareil demande moins
// d'animations, la roulette ne tourne pas : la bille est déjà dans sa case (comme dans roulette.ts).
function Roulette({ kit }: { kit: Kit }) {
  const invalidate = useThree((s) => s.invalidate)
  const clock = useThree((s) => s.clock)
  const turn = useWheel.getState().turn
  const spin = useRef({ from: turn, to: turn, start: 0, duration: 0 })
  useEffect(
    () =>
      useWheel.subscribe((state, before) => {
        if (state.turn === before.turn) return
        spin.current = { from: spin.current.to, to: state.turn, start: clock.elapsedTime, duration: still() ? 0 : SPIN_MS / 1000 }
        invalidate()
      }),
    [invalidate, clock],
  )
  useFrame((state) => {
    const { from, to, start, duration } = spin.current
    const t = duration > 0 ? (state.clock.elapsedTime - start) / duration : 1
    const pose = wheelPose(still() ? 1 : t, from, to)
    kit.rotor.rotation.y = pose.rotor
    const drop = (TRACK - pose.radius) / (TRACK - POCKET)
    const at = onWheel(pose.ball, pose.radius)
    kit.bille.position.set(at.x, FELT + 0.02 + 0.021 * drop + pose.lift, at.z)
    if (t < 1 && !still()) state.invalidate()
  })
  return (
    <>
      <primitive object={kit.rotor} position={[WHEEL.x, FELT + 0.02, WHEEL.z]} />
      <primitive object={kit.bille} />
    </>
  )
}

// Les jetons du visiteur, dessinés par instances : un appel de dessin par matière. Un jeton gagné tombe sur sa pile.
function Chips({ kit }: { kit: Kit }) {
  const invalidate = useThree((s) => s.invalidate)
  const lots = useMemo(() => {
    const scale = CHIP.radius / 0.02
    return meshesOf(kit.jeton).map((mesh) => {
      const lot = new InstancedMesh(mesh.geometry, mesh.material, CHIP.max)
      lot.userData.tinted = materialName(mesh) === 'Jeton'
      lot.userData.scale = scale
      lot.count = 0
      const white = new Color('#ffffff')
      for (let i = 0; i < CHIP.max; i++) lot.setColorAt(i, white)
      return lot
    })
  }, [kit])
  useEffect(() => () => lots.forEach((lot) => lot.dispose()), [lots])

  const heights = useRef<number[]>([])
  const targets = useRef(chipsOf(useGame.getState().chips))
  useEffect(() => {
    const paint = () => {
      const chips = chipsOf(useGame.getState().chips)
      targets.current = chips
      const color = new Color()
      for (const lot of lots) {
        lot.count = chips.length
        if (lot.userData.tinted) chips.forEach((chip, i) => lot.setColorAt(i, color.set(chip.color)))
        if (lot.instanceColor) lot.instanceColor.needsUpdate = true
      }
      invalidate()
    }
    paint()
    return useGame.subscribe((state, before) => {
      if (state.chips !== before.chips) paint()
    })
  }, [lots, invalidate])

  const matrix = useMemo(() => new Matrix4(), [])
  const place = useMemo(() => new Vector3(), [])
  const size = useMemo(() => new Vector3(), [])
  useFrame((state, dt) => {
    const chips = targets.current
    const k = still() ? 1 : ease(dt, 9)
    let moving = false
    for (let i = 0; i < chips.length; i++) {
      const goal = chips[i].y
      const current = heights.current[i] ?? goal + 0.22 + (i % CHIP.perPile) * 0.012
      const next = Math.abs(goal - current) < 0.0005 ? goal : current + (goal - current) * k
      if (next !== goal) moving = true
      heights.current[i] = next
      place.set(chips[i].x, next, chips[i].z)
      size.setScalar(lots[0]?.userData.scale ?? 1)
      matrix.compose(place, FLAT, size)
      for (const lot of lots) lot.setMatrixAt(i, matrix)
    }
    heights.current.length = chips.length
    for (const lot of lots) lot.instanceMatrix.needsUpdate = true
    if (moving) state.invalidate()
  })
  return (
    <>
      {lots.map((lot) => (
        <primitive key={lot.uuid} object={lot} />
      ))}
    </>
  )
}

type Flight = { pose: Pose; flip: number; start: number }


// Une texture par carte, peinte une fois.
function faceTexture(id: CardId) {
  const canvas = document.createElement('canvas')
  canvas.width = FACE.width
  canvas.height = FACE.height
  const ctx = canvas.getContext('2d')
  if (ctx) paintFace(ctx, cardById(id), typeof Path2D === 'undefined' ? null : (d) => new Path2D(d))
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 4
  return texture
}

// Les dix cartes de la Maison. Chacune a sa place (donne, jeu du visiteur ou sabot) et y vole en se retournant.
function Cards({ kit }: { kit: Kit }) {
  const invalidate = useThree((s) => s.invalidate)
  const clock = useThree((s) => s.clock)
  const cards = useMemo(
    () =>
      CARD_IDS.map((id) => {
        const outer = new Group()
        const inner = kit.carte.clone()
        inner.scale.setScalar(CARD_SCALE)
        const texture = faceTexture(id)
        // Une face un peu moins blanche que le papier : sous la lampe, elle ne brûle pas.
        const face = new MeshStandardMaterial({ map: texture, color: '#ddd6c9', roughness: 0.7 })
        for (const mesh of meshesOf(inner)) if (materialName(mesh) === 'Carte_face') mesh.material = face
        outer.add(inner)
        const pose = cardPose(id, [], [])
        outer.position.set(pose.x, pose.y, pose.z)
        outer.visible = false
        return { id, outer, inner, texture, face, flight: { pose, flip: Math.PI, start: 0 } as Flight }
      }),
    [kit],
  )
  useEffect(
    () => () =>
      cards.forEach((card) => {
        card.texture.dispose()
        card.face.dispose()
      }),
    [cards],
  )

  useEffect(() => {
    const aim = () => {
      const { hand, active } = useGame.getState()
      const dealt = hand.map((d) => d.id)
      for (const card of cards) {
        const pose = cardPose(card.id, dealt, active)
        const fromShoe = !card.flight.pose.shown && pose.shown
        // Une nouvelle donne part du sabot carte après carte.
        card.flight = { ...card.flight, pose, start: clock.elapsedTime + (fromShoe ? Math.max(0, dealt.indexOf(card.id)) * 0.16 : 0) }
      }
      invalidate()
    }
    aim()
    return useGame.subscribe((state, before) => {
      if (state.hand !== before.hand || state.active !== before.active) aim()
    })
  }, [cards, invalidate, clock])

  useFrame((state, dt) => {
    const calm = still()
    let moving = false
    const t = state.clock.elapsedTime
    for (const card of cards) {
      const { pose, start } = card.flight
      if (t < start && !calm) {
        moving = true
        continue
      }
      const o = card.outer
      const k = calm ? 1 : ease(dt, 7)
      const dx = pose.x - o.position.x
      const dz = pose.z - o.position.z
      const far = Math.hypot(dx, dz)
      o.position.x += dx * k
      o.position.z += dz * k
      // En vol, la carte s'élève un peu ; elle se pose à plat.
      const lift = calm ? 0 : Math.min(far, 0.5) * 0.35
      o.position.y += (pose.y + lift - o.position.y) * k
      o.rotation.y += (pose.yaw - o.rotation.y) * k
      // Le modèle de carte est posé face visible : la retourner, c'est la montrer de dos.
      const flip = pose.up ? 0 : Math.PI
      card.flight.flip += (flip - card.flight.flip) * (calm ? 1 : ease(dt, 5.5))
      card.inner.rotation.z = card.flight.flip
      o.visible = pose.shown || far > 0.03
      if (far > 0.001 || Math.abs(flip - card.flight.flip) > 0.002) moving = true
    }
    if (moving) state.invalidate()
  })
  return (
    <>
      {cards.map((card) => (
        <primitive key={card.id} object={card.outer} />
      ))}
    </>
  )
}

// La scène seule, sans sa toile : c'est elle que les tests montent.
export function CasinoScene() {
  const kit = useKit()
  return (
    <>
      <Camera />
      <Lights kit={kit} />
      <Furniture kit={kit} />
      <Roulette kit={kit} />
      <Chips kit={kit} />
      <Cards kit={kit} />
    </>
  )
}

// Le chunk 3D de la salle, chargé en lazy() par Room.tsx, et seulement aux niveaux de qualité moyen et haut.
export default function Casino() {
  return (
    <div aria-hidden className="cgi-scene">
      <Stage>
        <Suspense fallback={null}>
          <CasinoScene />
        </Suspense>
      </Stage>
    </div>
  )
}
