import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  TubeGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type Object3D,
  type PerspectiveCamera,
} from 'three'
import ErrorBoundary from '../../../components/ErrorBoundary'
import { useQuality } from '../../../lib/quality'
import { PRESENT, STOPS } from '../data/stops'
import { useVisit } from '../state'
import { gallery, regard, surMouvement, trajet, viseur } from '../trajet'
import { AVANT, DISTANCES, droiteA, LATERAL, LONGUEUR, placeDe, poseA } from '../voie'
import { INK, layout, PAPER, prng, SCULPT_Y, SIGNAL, SPHERE, textures } from './commun'
import { Airs, Etoiles, Teinte } from './Ciel'
import Decors from './Decor'
import Exhibit from './Exhibit'
import { Mobilier, Voie } from './Mobilier'
import Portiques from './Portiques'

// Bloom et vignette : un chunk à part, chargé seulement en qualité haute.
const Effets = lazy(() => import('./Effets'))

const HAUT = new Vector3(0, 1, 0)
const D_PRESENT = DISTANCES[PRESENT]

// La Réserve des souvenirs, vue depuis une embarcation sur rails.
// La voie serpente dans la mémoire du voyageur, entre des étagères de petites sphères lumineuses.
// À chaque station, une grande sphère de verre garde une réussite de l'Humanité.
// Après 2026, la voie et les étagères se défont : le futur s'efface.
export default function Reserve() {
  const tier = useQuality((s) => s.tier)
  const invalidate = useThree((s) => s.invalidate)

  // En rendu à la demande (pause, mode sobre), rien ne bouge tout seul :
  // on redessine une image quand l'embarcation avance ou quand un souvenir change d'état.
  useEffect(() => {
    const redraw = () => invalidate()
    surMouvement(redraw)
    const unsubscribe = useVisit.subscribe(redraw)
    window.addEventListener('resize', redraw)
    window.addEventListener('pointermove', redraw, { passive: true })
    return () => {
      surMouvement(null)
      unsubscribe()
      window.removeEventListener('resize', redraw)
      window.removeEventListener('pointermove', redraw)
    }
  }, [invalidate])

  const places = useMemo(() => STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index) : null)), [])
  // Le mobilier modelé dans Blender remplace les formes simples dès qu'il est chargé ; s'il manque, elles restent.
  const [wagon, setWagon] = useState<Object3D | null>(null)
  const [mobilier, setMobilier] = useState(false)
  const mobilierPret = useCallback(() => setMobilier(true), [])

  return (
    <>
      <color attach="background" args={[INK]} />
      <fog attach="fog" args={[INK, 12, 62]} />
      <Eclairage />
      <Wagon modele={wagon} />
      {!wagon && <Rails />}
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <Voie onWagon={setWagon} />
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <Mobilier places={places} onPret={mobilierPret} />
        </Suspense>
      </ErrorBoundary>
      <Decors />
      <Etoiles key={`etoiles-${tier}`} />
      <Airs key={`airs-${tier}`} />
      <Teinte />
      <Portiques key={`portiques-${tier}`} barres={!mobilier} />
      {STOPS.map((stop, index) => {
        const place = places[index]
        return stop.kind === 'piece' && place ? (
          <Exhibit key={stop.key} stop={stop} index={index} position={place.position} rotationY={place.rotationY} socle={!mobilier} />
        ) : null
      })}
      <Plaque />
      <Porte />
      {tier === 'high' && (
        <Suspense fallback={null}>
          <Effets />
        </Suspense>
      )}
    </>
  )
}

// Éclairage de studio, calculé une seule fois : trois panneaux lumineux reflétés par les pièces.
export function Eclairage() {
  return (
    <>
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3.2} position={[0, 5, 3]} scale={[9, 4, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.4} position={[-6, 2, 2]} scale={[4, 6, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={1} color={SIGNAL} position={[6, 1, -3]} scale={[3, 5, 1]} rotation-y={-Math.PI / 2} />
      </Environment>
      <directionalLight position={[3, 6, 5]} intensity={0.7} />
    </>
  )
}

// Angle, vu de l'embarcation à l'arrêt, entre la voie et la pièce de la station.
const ANGLE_PIECE = Math.atan2(LATERAL, AVANT)

// L'embarcation et le regard du visiteur.
// L'embarcation suit les rails ; la tête, elle, tourne librement (souris ou doigt),
// et se tourne d'elle-même vers la pièce quand on arrive à une station.
// `modele` : l'embarcation modelée dans Blender, quand elle est arrivée. Sinon, une coque faite de quelques boîtes.
function Wagon({ modele }: { modele: Object3D | null }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const coque = useRef<Group>(null)
  const etat = useRef({ cap: new Quaternion(), yaw: 0, pitch: 0, roulis: 0, pret: false, examen: 0, orbite: 0 })
  // Le centre de chaque sphère de verre : là où regarde la caméra quand on examine une pièce.
  const centres = useMemo(() => STOPS.map((stop, index) => (stop.kind === 'piece' ? placeDe(index).position.addScaledVector(HAUT, SCULPT_Y) : null)), [])
  const outils = useMemo(
    () => ({
      position: new Vector3(),
      direction: new Vector3(),
      cible: new Vector3(),
      devant: new Vector3(),
      matrice: new Matrix4(),
      cap: new Quaternion(),
      tourner: new Quaternion(),
      pencher: new Quaternion(),
      rouler: new Quaternion(),
      axeX: new Vector3(1, 0, 0),
      axeZ: new Vector3(0, 0, 1),
      oeil: new Vector3(),
      viser: new Vector3(),
      ecran: new Vector3(),
      orbite: new Quaternion(),
    }),
    [],
  )

  useFrame((state, delta) => {
    const { width, height } = state.size
    // Même condition que la variante CSS `wide:` : la page et la scène changent de mise en page ensemble.
    layout.wide = width >= 768 && width / height >= 1.2
    const o = outils
    const e = etat.current
    const dt = Math.min(delta, 0.1)
    const k = e.pret ? 1 - Math.exp(-dt * 6) : 1
    // En pause, plus rien ne remue : ni vibration, ni roulis, ni effet de vitesse.
    const anime = !useQuality.getState().paused
    const vitesse = Math.abs(trajet.v)

    // À pleine vitesse, le champ de vision s'ouvre un peu : on sent l'accélération.
    // Quand on examine une pièce, le champ se resserre : on la regarde de près, comme à la loupe.
    const fov = MathUtils.lerp((layout.wide ? 62 : 80) + (anime ? 7 * MathUtils.smoothstep(vitesse, 4, 30) : 0), layout.wide ? 42 : 60, e.examen)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = e.pret ? camera.fov + (fov - camera.fov) * k : fov
      camera.updateProjectionMatrix()
    }
    e.pret = true

    // L'embarcation : posée sur la voie, tournée dans le sens de la marche.
    poseA(trajet.d, o.position, o.direction)
    o.matrice.lookAt(o.position, o.cible.copy(o.position).add(o.direction), HAUT)
    o.cap.setFromRotationMatrix(o.matrice)
    e.cap.slerp(o.cap, k)
    // Dans un virage, l'embarcation penche vers l'intérieur, d'autant plus qu'elle va vite.
    // On regarde trois mètres plus loin sur la voie pour savoir de quel côté elle tourne.
    poseA(trajet.d + 3, o.cible, o.devant)
    const virage = o.direction.z * o.devant.x - o.direction.x * o.devant.z
    const roulis = anime ? MathUtils.clamp(virage * vitesse * 0.045, -0.08, 0.08) : 0
    e.roulis += (roulis - e.roulis) * k
    o.rouler.setFromAxisAngle(o.axeZ, e.roulis)
    if (coque.current) {
      coque.current.position.copy(o.position)
      coque.current.quaternion.copy(e.cap).multiply(o.rouler)
    }

    // À l'arrêt devant une pièce, la tête se tourne vers elle (à droite de la voie).
    const focus = gallery.focus
    const station = Math.round(focus)
    const arrive = 1 - MathUtils.smoothstep(Math.abs(focus - station), 0, 0.22)
    const devantPiece = STOPS[station].kind === 'piece' ? arrive : 0
    const versPiece = layout.wide ? ANGLE_PIECE - 0.42 : ANGLE_PIECE
    let yaw = -versPiece * devantPiece
    let pitch = layout.wide ? -0.03 : -0.24 * devantPiece - 0.04
    // Regard libre : la souris ou le doigt font tourner la tête.
    if (!useQuality.getState().paused) {
      // Sur écran étroit le champ est petit : on tourne moins, pour ne pas perdre la pièce de vue.
      yaw -= regard.x * (layout.wide ? 0.75 : 0.3)
      pitch -= regard.y * 0.3
    }
    e.yaw += (yaw - e.yaw) * k
    e.pitch += (pitch - e.pitch) * k

    // Une légère vibration des rails, proportionnelle à la vitesse.
    const vibration = anime ? Math.sin(state.clock.elapsedTime * 34) * 0.005 * Math.min(1, vitesse / 14) : 0
    camera.position.copy(o.position).addScaledVector(HAUT, 1.15 + vibration)
    camera.quaternion
      .copy(e.cap)
      .multiply(o.rouler)
      .multiply(o.tourner.setFromAxisAngle(HAUT, e.yaw))
      .multiply(o.pencher.setFromAxisAngle(o.axeX, e.pitch))
    // Examiner une pièce : la caméra quitte l'embarcation, vient se placer devant la sphère et tourne lentement autour.
    // La souris ou le doigt font tourner plus vite, et monter ou descendre le regard.
    const centre = centres[station]
    const examine = centre && useVisit.getState().examen ? 1 : 0
    e.examen += (examine - e.examen) * (1 - Math.exp(-dt * 3.2))
    if (!examine && e.examen < 0.002) {
      e.examen = 0
      e.orbite = 0
    }
    if (centre) {
      // Où est la pièce à l'écran : l'interface y pose le bouton « Examiner ».
      o.ecran.copy(centre).project(camera)
      viseur.x = (o.ecran.x + 1) / 2
      viseur.y = (1 - o.ecran.y) / 2
      viseur.visible = arrive > 0.97 && o.ecran.z < 1 && e.examen < 0.05
      o.ecran.copy(centre).addScaledVector(HAUT, SPHERE).project(camera)
      viseur.rayon = Math.abs((1 - o.ecran.y) / 2 - viseur.y)
      if (e.examen > 0) {
        if (examine && anime) e.orbite += dt * 0.2
        const depart = Math.atan2(camera.position.x - centre.x, camera.position.z - centre.z)
        const angle = depart + e.orbite + regard.x * 1.2
        const rayon = layout.wide ? 3.3 : 4.4
        o.oeil.set(centre.x + Math.sin(angle) * rayon, centre.y + 0.3 - regard.y * 0.8, centre.z + Math.cos(angle) * rayon)
        // Sur écran étroit, les faits s'affichent en bas : on vise un peu sous la pièce pour la faire monter dans l'image.
        o.viser.copy(centre)
        if (!layout.wide) o.viser.y -= 0.6
        o.matrice.lookAt(o.oeil, o.viser, HAUT)
        o.orbite.setFromRotationMatrix(o.matrice)
        const t = MathUtils.smoothstep(e.examen, 0, 1)
        camera.position.lerp(o.oeil, t)
        camera.quaternion.slerp(o.orbite, t)
      }
    } else {
      viseur.visible = false
    }

    // En rendu à la demande, on redessine jusqu'à ce que tout soit arrivé : la tête, le roulis, le champ.
    // Et tant qu'on examine une pièce : la caméra tourne sans cesse.
    const reste = Math.abs(yaw - e.yaw) + Math.abs(pitch - e.pitch) + Math.abs(roulis - e.roulis) + Math.abs(fov - camera.fov) * 0.02
    if (reste > 1e-3 || e.examen > 0) state.invalidate()
  })

  const m = useMemo(
    () => ({
      coque: new MeshStandardMaterial({ color: '#17171c', roughness: 0.45, metalness: 0.4 }),
      lisere: new MeshBasicMaterial({ color: SIGNAL, toneMapped: false }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((material) => material.dispose()), [m])

  return (
    // Repère de l'embarcation : -z = vers l'avant, comme une caméra.
    <group ref={coque}>
      {modele ? (
        <primitive object={modele} />
      ) : (
        <>
          <RoundedBox args={[1.5, 0.5, 2.5]} radius={0.12} smoothness={3} material={m.coque} position={[0, 0.3, 0.1]} />
          {/* La proue, visible en bas de l'image : on sent qu'on est à bord. */}
          <RoundedBox args={[1.5, 0.3, 0.14]} radius={0.06} smoothness={3} material={m.coque} position={[0, 0.5, -1.2]} />
          <mesh material={m.lisere} position={[0, 0.655, -1.265]}>
            <boxGeometry args={[1.38, 0.008, 0.012]} />
          </mesh>
          <RoundedBox args={[0.1, 0.22, 2.3]} radius={0.04} smoothness={3} material={m.coque} position={[-0.74, 0.55, 0.05]} />
          <RoundedBox args={[0.1, 0.22, 2.3]} radius={0.04} smoothness={3} material={m.coque} position={[0.74, 0.55, 0.05]} />
        </>
      )}
    </group>
  )
}

// Les rails et leurs traverses. Passé : nets et continus. Après 2026 : plus pâles, avec des traverses manquantes.
function Rails() {
  const traverses = useRef<InstancedMesh>(null)
  const { passe, futur, matrices } = useMemo(() => {
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    const random = prng(2026)
    const gauche: { passe: Vector3[]; futur: Vector3[] } = { passe: [], futur: [] }
    const droit: { passe: Vector3[]; futur: Vector3[] } = { passe: [], futur: [] }
    const matrices: Matrix4[] = []
    const base = new Matrix4()
    const cible = new Vector3()
    const echelle = new Vector3(1.5, 0.06, 0.16)
    for (let d = 0; d <= LONGUEUR; d += 0.5) {
      poseA(d, position, direction)
      droiteA(d, droite)
      const cote = d <= D_PRESENT + 0.25 ? 'passe' : 'futur'
      // Le rail du passé et celui du futur se touchent : le point de jonction va dans les deux.
      const g = position.clone().addScaledVector(droite, -0.55).addScaledVector(HAUT, 0.06)
      const r = position.clone().addScaledVector(droite, 0.55).addScaledVector(HAUT, 0.06)
      gauche[cote].push(g)
      droit[cote].push(r)
      if (cote === 'futur' && gauche.futur.length === 1) {
        gauche.passe.push(g)
        droit.passe.push(r)
      }
      // Une traverse tous les mètres ; dans le futur, il en manque de plus en plus.
      if (d % 1 === 0) {
        const avancee = Math.max(0, (d - D_PRESENT) / (LONGUEUR - D_PRESENT))
        if (random() < 0.75 * avancee) continue
        base.lookAt(position, cible.copy(position).add(direction), HAUT)
        matrices.push(new Matrix4().compose(position.clone(), new Quaternion().setFromRotationMatrix(base), echelle))
      }
    }
    const tube = (pts: Vector3[]) => new TubeGeometry(new CatmullRomCurve3(pts), pts.length * 2, 0.035, 6)
    return {
      passe: [tube(gauche.passe), tube(droit.passe)],
      futur: [tube(gauche.futur), tube(droit.futur)],
      matrices,
    }
  }, [])

  useLayoutEffect(() => {
    const mesh = traverses.current
    if (!mesh) return
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    mesh.instanceMatrix.needsUpdate = true
  }, [matrices])

  const m = useMemo(
    () => ({
      passe: new MeshBasicMaterial({ color: new Color(PAPER).multiplyScalar(0.62), toneMapped: false }),
      futur: new MeshBasicMaterial({ color: new Color(PAPER).multiplyScalar(0.26), toneMapped: false }),
      traverse: new MeshStandardMaterial({ color: '#1b1b21', roughness: 0.6, metalness: 0.2 }),
    }),
    [],
  )
  useEffect(
    () => () => {
      ;[...passe, ...futur].forEach((geometry) => geometry.dispose())
      Object.values(m).forEach((material) => material.dispose())
    },
    [passe, futur, m],
  )

  return (
    <>
      {passe.map((geometry, i) => (
        <mesh key={`p${i}`} geometry={geometry} material={m.passe} />
      ))}
      {futur.map((geometry, i) => (
        <mesh key={`f${i}`} geometry={geometry} material={m.futur} />
      ))}
      <instancedMesh ref={traverses} args={[undefined, m.traverse, matrices.length]} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
    </>
  )
}

// La plaque tournante de 2026 : le présent, d'où partent les voies du futur.
function Plaque() {
  const disque = useRef<Group>(null)
  const place = useMemo(() => {
    const position = new Vector3()
    poseA(D_PRESENT, position, new Vector3())
    return position
  }, [])
  useFrame((_, delta) => {
    if (disque.current && !useQuality.getState().paused) disque.current.rotation.y += Math.min(delta, 0.1) * 0.08
  })
  return (
    <group position={[place.x, place.y - 0.12, place.z]}>
      <mesh>
        <cylinderGeometry args={[4.2, 4.2, 0.12, 64]} />
        <meshStandardMaterial color="#121216" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={0.07}>
        <torusGeometry args={[4.2, 0.03, 6, 96]} />
        <meshBasicMaterial color={SIGNAL} toneMapped={false} />
      </mesh>
      {/* Les rayons de la plaque tournent lentement, comme une roue qui attend qu'on mise. */}
      <group ref={disque} position-y={0.07}>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} rotation-y={(i * Math.PI) / 6} position-y={0}>
            <boxGeometry args={[0.03, 0.01, 8.2]} />
            <meshBasicMaterial color={PAPER} transparent opacity={i % 3 === 0 ? 0.5 : 0.16} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// La sortie : une porte de lumière au bout de la voie. Elle ne prend pas le brouillard,
// on l'aperçoit de loin, et elle s'intensifie quand on approche.
function Porte() {
  const { radial, vertical } = textures()
  const place = useMemo(() => {
    const position = new Vector3()
    const direction = new Vector3()
    poseA(DISTANCES[DISTANCES.length - 1], position, direction)
    direction.setY(0).normalize()
    return {
      position: position.clone().addScaledVector(direction, 7),
      // La porte fait face à l'embarcation qui arrive.
      rotationY: Math.atan2(-direction.x, -direction.z),
    }
  }, [])
  const m = useMemo(
    () => ({
      porte: new MeshBasicMaterial({ color: PAPER, transparent: true, toneMapped: false, fog: false }),
      lueur: new MeshBasicMaterial({ map: radial, color: '#ffe9d2', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
      sol: new MeshBasicMaterial({ map: vertical, color: PAPER, transparent: true, blending: AdditiveBlending, depthWrite: false }),
    }),
    [radial, vertical],
  )
  useEffect(() => () => Object.values(m).forEach((material) => material.dispose()), [m])
  useFrame(() => {
    // 0 de loin, 1 dans les dernières stations.
    const force = 1 - MathUtils.smoothstep(LONGUEUR - trajet.d, 25, 80)
    m.porte.opacity = force * force
    m.lueur.opacity = 0.05 + 0.23 * force
    m.sol.opacity = 0.3 * force
  })
  return (
    <group position={[place.position.x, place.position.y - 0.4, place.position.z]} rotation-y={place.rotationY}>
      <mesh position={[0, 2.05, 0]} material={m.porte}>
        <planeGeometry args={[2.5, 4.1]} />
      </mesh>
      <mesh position={[0, 2.05, -0.05]} material={m.lueur}>
        <planeGeometry args={[10, 10]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 3.6]} material={m.sol}>
        <planeGeometry args={[2.5, 7.2]} />
      </mesh>
    </group>
  )
}
