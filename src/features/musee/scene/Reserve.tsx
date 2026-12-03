import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type PerspectiveCamera,
} from 'three'
import { useQuality } from '../../../lib/quality'
import { PRESENT, STOPS } from '../data/stops'
import { useVisit } from '../state'
import { gallery, regard, surMouvement, trajet } from '../trajet'
import { AVANT, DISTANCES, droiteA, LATERAL, LONGUEUR, placeDe, poseA } from '../voie'
import { INK, layout, PAPER, prng, SIGNAL, textures } from './commun'
import Exhibit from './Exhibit'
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

  return (
    <>
      <color attach="background" args={[INK]} />
      <fog attach="fog" args={[INK, 12, 62]} />
      <Eclairage />
      <Wagon />
      <Rails />
      <Etageres key={tier} />
      <Lointain key={`lointain-${tier}`} />
      <Portiques key={`portiques-${tier}`} />
      {STOPS.map((stop, index) => {
        const place = places[index]
        return stop.kind === 'piece' && place ? (
          <Exhibit key={stop.key} stop={stop} index={index} position={place.position} rotationY={place.rotationY} />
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
function Wagon() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const coque = useRef<Group>(null)
  const etat = useRef({ cap: new Quaternion(), yaw: 0, pitch: 0, roulis: 0, pret: false })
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
    const fov = (layout.wide ? 62 : 80) + (anime ? 7 * MathUtils.smoothstep(vitesse, 4, 30) : 0)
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
    // En rendu à la demande, on redessine jusqu'à ce que tout soit arrivé : la tête, le roulis, le champ.
    const reste = Math.abs(yaw - e.yaw) + Math.abs(pitch - e.pitch) + Math.abs(roulis - e.roulis) + Math.abs(fov - camera.fov) * 0.02
    if (reste > 1e-3) state.invalidate()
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
      <RoundedBox args={[1.5, 0.5, 2.5]} radius={0.12} smoothness={3} material={m.coque} position={[0, 0.3, 0.1]} />
      {/* La proue, visible en bas de l'image : on sent qu'on est à bord. */}
      <RoundedBox args={[1.5, 0.3, 0.14]} radius={0.06} smoothness={3} material={m.coque} position={[0, 0.5, -1.2]} />
      <mesh material={m.lisere} position={[0, 0.655, -1.265]}>
        <boxGeometry args={[1.38, 0.008, 0.012]} />
      </mesh>
      <RoundedBox args={[0.1, 0.22, 2.3]} radius={0.04} smoothness={3} material={m.coque} position={[-0.74, 0.55, 0.05]} />
      <RoundedBox args={[0.1, 0.22, 2.3]} radius={0.04} smoothness={3} material={m.coque} position={[0.74, 0.55, 0.05]} />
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

// Les étagères de la mémoire : de petites sphères lumineuses de part et d'autre de la voie, en un seul appel de dessin.
// Côté passé elles brillent ; plus on avance dans le futur, plus elles ternissent et plus il en manque.
function Etageres() {
  const tier = useQuality((s) => s.tier)
  const ref = useRef<InstancedMesh>(null)
  const billes = useMemo(() => {
    const random = prng(1946)
    const ivoire = new Color(PAPER)
    const gris = new Color('#77777d')
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    const out: { p: Vector3; s: number; c: Color }[] = []
    const rangs = tier === 'low' ? 5 : 9
    for (let d = 0; d <= LONGUEUR; d += 0.95) {
      poseA(d, position, direction)
      droiteA(d, droite)
      const futur = Math.max(0, (d - D_PRESENT) / (LONGUEUR - D_PRESENT))
      for (const cote of [-1, 1]) {
        for (let r = 0; r < rangs; r++) {
          if (random() < 0.08 + 0.74 * futur * futur) continue
          const eclat = (0.28 + 0.7 * random() * random()) * (1 - 0.7 * futur)
          out.push({
            p: position
              .clone()
              .addScaledVector(droite, cote * (7.4 + r * 0.5 + random() * 0.3))
              .setY(-2.4 + r * 1.15 + random() * 0.15),
            s: 0.08 + random() * 0.06,
            c: ivoire.clone().lerp(gris, Math.min(1, futur * 1.2)).multiplyScalar(eclat),
          })
        }
      }
    }
    return out
  }, [tier])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new Matrix4()
    const droit = new Quaternion()
    const echelle = new Vector3()
    billes.forEach(({ p, s, c }, i) => {
      mesh.setMatrixAt(i, matrix.compose(p, droit, echelle.setScalar(s)))
      mesh.setColorAt(i, c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [billes])

  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, billes.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {tier !== 'low' && <Oubli />}
    </>
  )
}

// Le lointain : des milliers de souvenirs minuscules, très loin autour de la voie. La réserve paraît sans fin,
// et ils glissent lentement quand l'embarcation avance. Ils ne prennent pas le brouillard.
function Lointain() {
  const tier = useQuality((s) => s.tier)
  const geometry = useMemo(() => {
    const random = prng(2006)
    const total = tier === 'low' ? 900 : 2600
    const positions = new Float32Array(total * 3)
    for (let i = 0; i < total; i++) {
      // Un grand manchon autour de la voie : jamais à moins de 35 mètres.
      const angle = random() * Math.PI * 2
      const rayon = 35 + 90 * Math.sqrt(random())
      positions.set([Math.cos(angle) * rayon, Math.sin(angle) * rayon * 0.6 + 8, 40 - random() * (LONGUEUR + 90)], i * 3)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    return geometry
  }, [tier])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial color={PAPER} size={1.6} sizeAttenuation={false} transparent opacity={0.3} depthWrite={false} fog={false} toneMapped={false} />
    </points>
  )
}

// L'oubli : la poussière des souvenirs du futur, qui tombe le long de la voie après 2026.
function Oubli() {
  const dpr = useThree((s) => s.viewport.dpr)
  const { geometry, material } = useMemo(() => {
    const random = prng(2046)
    const total = 700
    const positions = new Float32Array(total * 3)
    const seed = new Float32Array(total)
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    for (let i = 0; i < total; i++) {
      // Plus dense vers 2046.
      const d = D_PRESENT + (LONGUEUR - D_PRESENT) * Math.sqrt(random())
      poseA(d, position, direction)
      droiteA(d, droite)
      position.addScaledVector(droite, (random() * 2 - 1) * 11)
      positions.set([position.x, random() * 9 - 2, position.z], i * 3)
      seed[i] = random()
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1))
    const material = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 40 }, uColor: { value: new Color(PAPER) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScale;
        attribute float aSeed;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          // Chaque grain tombe lentement, puis repart d'en haut.
          p.y = mod(position.y + 2.0 - uTime * (0.12 + 0.3 * aSeed), 9.0) - 2.0;
          p.x += sin(uTime * 0.4 + aSeed * 30.0) * 0.12;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (0.5 + aSeed) / -mv.z;
          vAlpha = smoothstep(-2.0, -0.6, p.y) * (0.25 + 0.5 * aSeed) * (1.0 - smoothstep(30.0, 60.0, -mv.z));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c);
          if (d > 0.25) discard;
          gl_FragColor = vec4(uColor, vAlpha * (1.0 - smoothstep(0.02, 0.25, d)));
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  useFrame((state) => {
    material.uniforms.uScale.value = 40 * dpr
    if (!useQuality.getState().paused) material.uniforms.uTime.value = state.clock.elapsedTime
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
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
