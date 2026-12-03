import { useLayoutEffect, useMemo, useRef, type ComponentType, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  MeshBasicMaterial,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type Material,
  type Mesh,
} from 'three'
import type { SculptureKey } from '../data/pieces'
import { PAPER, prng, SIGNAL, type SculptureProps } from './commun'
import Maquette from './Maquette'

// Les sculptures du musée : des maquettes symboliques, toutes dans le même langage
// (porcelaine claire + un accent orange), dessinées par le code. Aucun fichier à télécharger.
// Chacune tient dans une sphère de rayon 0,8 centrée sur l'origine.
// Pour en ajouter une : écrire un composant ici, l'inscrire dans SCULPTURES et META en bas du fichier.
// Pour utiliser un vrai modèle 3D à la place : poser le .glb dans public/models/ et passer par <Maquette> (voir Ingenuity).

const SPHERE = new SphereGeometry(1, 18, 12)
const CYLINDER = new CylinderGeometry(1, 1, 1, 8)
const BOX = new BoxGeometry(1, 1, 1)
const UP = new Vector3(0, 1, 0)
const IDENTITY = new Quaternion()

const place = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx, q = IDENTITY) =>
  new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(sx, sy, sz))

// Un cylindre tendu entre deux points.
function entre(a: Vector3, b: Vector3, radius: number) {
  const axis = new Vector3().subVectors(b, a)
  const length = axis.length()
  const q = new Quaternion().setFromUnitVectors(UP, axis.normalize())
  return new Matrix4().compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), q, new Vector3(radius, length, radius))
}

// Beaucoup de copies d'une même forme en un seul appel de dessin.
function Copies({ geometry, material, matrices }: { geometry: BufferGeometry; material: Material; matrices: Matrix4[] }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    mesh.instanceMatrix.needsUpdate = true
    // Si la forme ou la matière change, three recrée l'objet : il faut reposer les copies.
  }, [matrices, geometry, material])
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} frustumCulled={false} />
}

// Penche une sculpture vers le visiteur et la fait tourner sur son propre axe, comme sur un présentoir incliné.
function Incline({ tilt, speed, live, children }: { tilt: number; speed: number; live: { current: boolean }; children: ReactNode }) {
  const ref = useRef<Group>(null)
  useFrame((_, delta) => {
    if (live.current && ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * speed
  })
  return (
    <group rotation-x={tilt}>
      <group ref={ref}>{children}</group>
    </group>
  )
}

// 2008, la réserve de semences : des graines rangées en spirale, comme au cœur d'un tournesol.
function Graines({ body, accent, live }: SculptureProps) {
  const [claires, oranges] = useMemo(() => {
    const a: Matrix4[] = []
    const b: Matrix4[] = []
    const total = 260
    for (let i = 1; i <= total; i++) {
      const phi = Math.sqrt(i / total) * 1.3
      const theta = i * 2.39996323
      const normal = new Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))
      const tangent = new Vector3(Math.cos(phi) * Math.cos(theta), -Math.sin(phi), Math.cos(phi) * Math.sin(theta))
      const side = new Vector3().crossVectors(normal, tangent)
      const size = 0.03 + 0.02 * (i / total)
      const matrix = new Matrix4()
        .makeBasis(side, normal, tangent)
        .scale(new Vector3(size * 0.8, size * 0.42, size * 1.5))
        .setPosition(normal.x * 0.68, normal.y * 0.68 - 0.44, normal.z * 0.68)
      // Un grain sur 21 (nombre de Fibonacci) : les spirales apparaissent.
      ;(i % 21 === 0 ? b : a).push(matrix)
    }
    return [a, b]
  }, [])
  return (
    <Incline tilt={0.95} speed={0.22} live={live}>
      <Copies geometry={SPHERE} material={body} matrices={claires} />
      <Copies geometry={SPHERE} material={accent} matrices={oranges} />
    </Incline>
  )
}

// 2012, CRISPR : une double hélice d'ADN, coupée net à un endroit précis.
function Helice({ body, accent }: SculptureProps) {
  const { claires, oranges, liens, liensOranges, coupe } = useMemo(() => {
    const claires: Matrix4[] = []
    const oranges: Matrix4[] = []
    const liens: Matrix4[] = []
    const liensOranges: Matrix4[] = []
    const total = 30
    const point = (i: number, strand: 0 | 1) => {
      const angle = i * 0.44 + strand * Math.PI
      const lift = i >= 16 ? 0.12 : 0
      return new Vector3(Math.cos(angle) * 0.25, -0.8 + i * (1.5 / (total - 1)) + lift, Math.sin(angle) * 0.25)
    }
    for (let i = 0; i < total; i++) {
      const a = point(i, 0)
      const b = point(i, 1)
      const bord = i >= 14 && i <= 17
      ;(bord ? oranges : claires).push(place(a.x, a.y, a.z, 0.042), place(b.x, b.y, b.z, 0.042))
      ;(bord ? liensOranges : liens).push(entre(a, b, 0.011))
      // Les deux brins, interrompus à la coupure.
      if (i > 0 && i !== 16) liens.push(entre(point(i - 1, 0), a, 0.014), entre(point(i - 1, 1), b, 0.014))
    }
    return { claires, oranges, liens, liensOranges, coupe: (point(15, 0).y + point(16, 0).y) / 2 }
  }, [])
  const anneau = useMemo(() => new TorusGeometry(0.37, 0.006, 6, 64), [])
  return (
    <group>
      <Copies geometry={SPHERE} material={body} matrices={claires} />
      <Copies geometry={SPHERE} material={accent} matrices={oranges} />
      <Copies geometry={CYLINDER} material={body} matrices={liens} />
      <Copies geometry={CYLINDER} material={accent} matrices={liensOranges} />
      <mesh geometry={anneau} material={accent} position-y={coupe} rotation-x={Math.PI / 2} />
    </group>
  )
}

// 2015, les ondes gravitationnelles : deux astres qui tournent et font onduler l'espace-temps.
function Ondes({ body, accent, live, fade }: SculptureProps) {
  const dpr = useThree((s) => s.viewport.dpr)
  const a = useRef<Mesh>(null)
  const b = useRef<Mesh>(null)
  const { geometry, material } = useMemo(() => {
    const points: number[] = []
    const side = 50
    for (let i = 0; i < side; i++) {
      for (let j = 0; j < side; j++) {
        const x = (i / (side - 1) - 0.5) * 1.76
        const z = (j / (side - 1) - 0.5) * 1.76
        if (x * x + z * z <= 0.88 * 0.88) points.push(x, 0, z)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
    const material = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: 13 }, uFade: { value: 1 }, uColor: { value: new Color(PAPER) } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSize;
        uniform float uFade;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float r = length(p.xz);
          // Deux bras en spirale : la signature d'un couple d'astres qui tourne.
          float wave = sin(17.0 * r - uTime * 3.0 + 2.0 * atan(p.z, p.x));
          p.y += 0.075 * wave * smoothstep(0.05, 0.3, r) * (1.0 - 0.55 * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (0.75 + 0.45 * wave) / -mv.z;
          vAlpha = (1.0 - smoothstep(0.62, 0.86, r)) * (0.55 + 0.4 * wave) * uFade;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c);
          if (d > 0.25) discard;
          gl_FragColor = vec4(uColor, vAlpha * (1.0 - smoothstep(0.05, 0.25, d)));
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [])
  useFrame((state) => {
    material.uniforms.uFade.value = fade.current
    material.uniforms.uSize.value = 13 * dpr
    if (!live.current) return
    const t = state.clock.elapsedTime
    material.uniforms.uTime.value = t
    const angle = -t * 1.5
    a.current?.position.set(Math.cos(angle) * 0.1, 0.13, Math.sin(angle) * 0.1)
    b.current?.position.set(-Math.cos(angle) * 0.1, 0.13, -Math.sin(angle) * 0.1)
  })
  return (
    <group rotation-x={0.95}>
      <points geometry={geometry} material={material} />
      <mesh ref={a} geometry={SPHERE} material={accent} scale={0.05} position={[0.1, 0.13, 0]} />
      <mesh ref={b} geometry={SPHERE} material={body} scale={0.04} position={[-0.1, 0.13, 0]} />
    </group>
  )
}

// 2019, le trou noir M87* : un anneau de lumière, plus vif d'un côté, autour d'une ombre.
function TrouNoir({ live, fade }: SculptureProps) {
  const { anneau, ombre } = useMemo(
    () => ({
      ombre: new MeshBasicMaterial({ color: '#000000' }),
      anneau: new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFade: { value: 1 },
          uA: { value: new Color(SIGNAL) },
          uB: { value: new Color('#ffe3b8') },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uFade;
          uniform vec3 uA;
          uniform vec3 uB;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.2;
            float r = length(p);
            float angle = atan(p.y, p.x);
            float disque = exp(-pow((r - 0.55) / 0.15, 2.0));
            float filet = exp(-pow((r - 0.34) / 0.014, 2.0));
            // La matière qui vient vers nous paraît plus brillante : un côté de l'anneau domine.
            float doppler = 0.5 + 0.5 * cos(angle + 2.0);
            float remous = 0.86 + 0.14 * sin(angle * 3.0 - uTime * 0.7 + r * 9.0);
            float light = disque * (0.3 + 1.0 * doppler) * remous + filet * (0.35 + 0.65 * doppler);
            vec3 color = mix(uA, uB, clamp(light - 0.5, 0.0, 1.0));
            gl_FragColor = vec4(color * light * 1.5, light * uFade);
            #include <colorspace_fragment>
          }`,
      }),
    }),
    [],
  )
  useFrame((state) => {
    anneau.uniforms.uFade.value = fade.current
    if (live.current) anneau.uniforms.uTime.value = state.clock.elapsedTime
  })
  return (
    <group>
      <mesh geometry={SPHERE} material={ombre} scale={0.3} />
      <mesh material={anneau}>
        <planeGeometry args={[2.2, 2.2]} />
      </mesh>
    </group>
  )
}

// 2022, l'ignition : des faisceaux laser qui convergent sur une bille de combustible.
function Fusion({ body, accent, live }: SculptureProps) {
  const coeur = useRef<Mesh>(null)
  const faisceaux = useMemo(() => {
    const out: Matrix4[] = []
    for (const sign of [1, -1]) {
      for (const [polar, offset] of [
        [0.5, 0],
        [0.85, Math.PI / 8],
      ]) {
        for (let k = 0; k < 8; k++) {
          const phi = (k / 8) * Math.PI * 2 + offset
          const dir = new Vector3(Math.sin(polar) * Math.cos(phi), sign * Math.cos(polar), Math.sin(polar) * Math.sin(phi))
          out.push(entre(dir.clone().multiplyScalar(0.82), new Vector3(0, sign * 0.11, 0).addScaledVector(dir, 0.03), 0.006))
        }
      }
    }
    return out
  }, [])
  const anneau = useMemo(() => new TorusGeometry(0.1, 0.013, 8, 40), [])
  useFrame((state) => {
    if (!live.current || !coeur.current) return
    // Un battement bref toutes les quelques secondes : le tir.
    const tir = Math.pow(Math.max(0, Math.sin(state.clock.elapsedTime * 1.3)), 14)
    coeur.current.scale.setScalar(0.06 + 0.07 * tir)
  })
  return (
    <group>
      <Copies geometry={CYLINDER} material={body} matrices={faisceaux} />
      <mesh geometry={anneau} material={body} position-y={0.11} rotation-x={Math.PI / 2} />
      <mesh geometry={anneau} material={body} position-y={-0.11} rotation-x={Math.PI / 2} />
      <mesh ref={coeur} geometry={SPHERE} material={accent} scale={0.06} />
    </group>
  )
}

// 2029, la carte des abysses : un relief sous-marin, avec sa dorsale et sa fosse.
function Relief({ body, accent, live }: SculptureProps) {
  const [claires, oranges] = useMemo(() => {
    const side = 17
    const cell = 1.3 / side
    const columns: { x: number; z: number; h: number }[] = []
    for (let i = 0; i < side; i++) {
      for (let j = 0; j < side; j++) {
        const x = (i - (side - 1) / 2) * cell
        const z = (j - (side - 1) / 2) * cell
        const dorsale = 0.34 * Math.exp(-Math.pow(x * 0.9 + z * 0.45, 2) / 0.03)
        const fosse = 0.2 * Math.exp(-Math.pow(x - 0.42 + z * 0.2, 2) / 0.012)
        const houle = 0.2 + 0.1 * Math.sin(x * 4.1 + 1.3) * Math.cos(z * 3.3) + 0.06 * Math.sin((x + z) * 7)
        columns.push({ x, z, h: Math.min(0.75, Math.max(0.03, houle + dorsale - fosse)) })
      }
    }
    // Les sommets en orange : les dernières zones blanches de la carte.
    const seuil = [...columns].sort((p, q) => q.h - p.h)[Math.floor(columns.length * 0.05)].h
    const a: Matrix4[] = []
    const b: Matrix4[] = []
    for (const { x, z, h } of columns) (h >= seuil ? b : a).push(place(x, -0.3 + h / 2, z, cell * 0.8, h, cell * 0.8))
    return [a, b]
  }, [])
  return (
    <Incline tilt={0.62} speed={0.12} live={live}>
      <Copies geometry={BOX} material={body} matrices={claires} />
      <Copies geometry={BOX} material={accent} matrices={oranges} />
    </Incline>
  )
}

// 2033, le grille-pain réparable : une vue éclatée, chaque pièce accessible, quatre vis.
function GrillePain({ body, accent, live }: SculptureProps) {
  const gauche = useRef<Mesh>(null)
  const droite = useRef<Mesh>(null)
  const tartines = useRef<Group>(null)
  const { resistances, vis } = useMemo(() => {
    const resistances: Matrix4[] = []
    for (const x of [-0.13, 0.13]) for (let k = 0; k < 5; k++) resistances.push(place(x, -0.02, -0.22 + k * 0.11, 0.012, 0.4, 0.012))
    const couche = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
    const vis: Matrix4[] = []
    for (const x of [-0.3, 0.3]) for (const y of [-0.18, 0.2]) for (const z of [-0.26, 0.26]) vis.push(place(x, y, z, 0.02, 0.09, 0.02, couche))
    return { resistances, vis }
  }, [])
  useFrame((state) => {
    if (!live.current) return
    const t = state.clock.elapsedTime
    const ecart = 0.44 + 0.05 * Math.sin(t * 0.9)
    if (gauche.current) gauche.current.position.x = -ecart
    if (droite.current) droite.current.position.x = ecart
    if (tartines.current) tartines.current.position.y = 0.44 + 0.05 * Math.sin(t * 1.5)
  })
  return (
    <group position-y={-0.04}>
      <RoundedBox ref={gauche} args={[0.15, 0.6, 0.74]} radius={0.06} smoothness={3} material={body} position={[-0.44, 0, 0]} />
      <RoundedBox ref={droite} args={[0.15, 0.6, 0.74]} radius={0.06} smoothness={3} material={body} position={[0.44, 0, 0]} />
      <RoundedBox args={[0.92, 0.06, 0.8]} radius={0.025} smoothness={3} material={body} position={[0, -0.5, 0]} />
      <mesh geometry={BOX} material={body} scale={[0.09, 0.46, 0.6]} position={[0, -0.04, 0]} />
      <Copies geometry={BOX} material={accent} matrices={resistances} />
      <Copies geometry={CYLINDER} material={accent} matrices={vis} />
      <group ref={tartines} position-y={0.44}>
        <RoundedBox args={[0.06, 0.4, 0.42]} radius={0.028} smoothness={3} material={body} position={[-0.13, 0, 0]} rotation-z={0.07} />
        <RoundedBox args={[0.06, 0.4, 0.42]} radius={0.028} smoothness={3} material={body} position={[0.13, 0.05, 0]} rotation-z={-0.05} />
      </group>
    </group>
  )
}

// 2036, la fin du charbon : trois éoliennes, face au visiteur.
function Eoliennes({ body, accent, live }: SculptureProps) {
  const rotors = useRef<(Group | null)[]>([])
  const mat = useMemo(() => new CylinderGeometry(0.012, 0.03, 1, 10), [])
  const socle = useMemo(() => new CylinderGeometry(0.74, 0.74, 0.03, 48), [])
  const turbines = [
    { x: -0.4, z: 0.08, h: 1.2, speed: 1.1 },
    { x: 0.1, z: -0.22, h: 0.95, speed: 1.5 },
    { x: 0.46, z: 0.2, h: 0.72, speed: 2 },
  ]
  useFrame((_, delta) => {
    if (!live.current) return
    rotors.current.forEach((rotor, i) => {
      if (rotor) rotor.rotation.z -= Math.min(delta, 0.1) * turbines[i].speed
    })
  })
  return (
    <group position-y={-0.72} rotation-y={-0.25}>
      <mesh geometry={socle} material={body} />
      {turbines.map(({ x, z, h }, i) => {
        const pale = h * 0.36
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh geometry={mat} material={body} scale={[1, h, 1]} position-y={h / 2} />
            <mesh geometry={BOX} material={body} scale={[0.05, 0.05, 0.12]} position={[0, h, 0.02]} />
            <group
              ref={(el) => {
                rotors.current[i] = el
              }}
              position={[0, h, 0.09]}
              rotation-z={i * 0.7}
            >
              <mesh geometry={SPHERE} material={accent} scale={0.03} />
              {[0, 1, 2].map((k) => (
                <group key={k} rotation-z={(k * Math.PI * 2) / 3}>
                  <mesh geometry={BOX} material={body} scale={[0.034, pale, 0.008]} position-y={pale / 2} />
                </group>
              ))}
            </group>
          </group>
        )
      })}
    </group>
  )
}

// 2040, la couche d'ozone : un globe, son bouclier de points, et une cicatrice qui se referme.
function Ozone({ body, accent, live }: SculptureProps) {
  const cicatrice = useRef<Mesh>(null)
  const trou = 0.42
  const bouclier = useMemo(() => {
    const out: Matrix4[] = []
    const total = 560
    for (let i = 0; i < total; i++) {
      const y = 1 - (2 * (i + 0.5)) / total
      const radius = Math.sqrt(1 - y * y)
      const theta = i * 2.39996323
      // Pas de points autour du pôle : c'est le trou.
      if (Math.acos(y) < trou) continue
      out.push(place(Math.cos(theta) * radius * 0.64, y * 0.64, Math.sin(theta) * radius * 0.64, 0.011))
    }
    return out
  }, [])
  const anneau = useMemo(() => new TorusGeometry(0.64 * Math.sin(trou), 0.007, 6, 64), [])
  useFrame((state) => {
    if (!live.current || !cicatrice.current) return
    // La cicatrice se resserre lentement, puis recommence.
    const cycle = (state.clock.elapsedTime * 0.12) % 1
    cicatrice.current.scale.setScalar(1 - 0.75 * cycle * cycle)
  })
  return (
    <Incline tilt={0.7} speed={0.1} live={live}>
      <mesh geometry={SPHERE} material={body} scale={0.42} />
      <Copies geometry={SPHERE} material={body} matrices={bouclier} />
      <mesh ref={cicatrice} geometry={anneau} material={accent} position-y={0.64 * Math.cos(trou)} rotation-x={Math.PI / 2} />
    </Incline>
  )
}

// 2046, la mémoire : un réseau de neurones dont quelques-uns s'allument.
function Neurones({ body, accent, live }: SculptureProps) {
  const eveilles = useRef<InstancedMesh>(null)
  const { noeuds, liens, actifs } = useMemo(() => {
    const random = prng(46)
    const points: Vector3[] = []
    while (points.length < 46) {
      const p = new Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1)
      if (p.lengthSq() <= 1) points.push(p.multiply(new Vector3(0.66, 0.54, 0.54)))
    }
    const noeuds: Matrix4[] = []
    const actifs: { p: Vector3; size: number; phase: number }[] = []
    points.forEach((p, i) => {
      const size = 0.02 + random() * 0.022
      if (i % 6 === 0) actifs.push({ p, size: size * 1.25, phase: random() * 6.28 })
      else noeuds.push(place(p.x, p.y, p.z, size))
    })
    const liens: Matrix4[] = []
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        if (points[i].distanceTo(points[j]) < 0.3) liens.push(entre(points[i], points[j], 0.0045))
      }
    }
    return { noeuds, liens, actifs }
  }, [])
  const matrix = useMemo(() => new Matrix4(), [])
  const dessiner = (t: number) => {
    const mesh = eveilles.current
    if (!mesh) return
    actifs.forEach(({ p, size, phase }, i) => {
      const pulse = 1 + 0.5 * Math.pow(Math.max(0, Math.sin(t * 1.7 + phase)), 6)
      mesh.setMatrixAt(i, matrix.compose(p, IDENTITY, new Vector3(size * pulse, size * pulse, size * pulse)))
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => dessiner(0))
  useFrame((state) => {
    if (live.current) dessiner(state.clock.elapsedTime)
  })
  return (
    <group>
      <Copies geometry={SPHERE} material={body} matrices={noeuds} />
      <Copies geometry={CYLINDER} material={body} matrices={liens} />
      <instancedMesh ref={eveilles} args={[SPHERE, accent, actifs.length]} frustumCulled={false} />
    </group>
  )
}

// 2021 et 2022 : de vraies maquettes, publiées par la NASA (github.com/nasa/NASA-3D-Resources).
const Ingenuity = () => <Maquette url="/models/ingenuity.glb" />
// Penché vers le visiteur : on voit le miroir doré au-dessus du pare-soleil.
const Webb = () => <Maquette url="/models/webb.glb" rotation={[0.45, 0, 0]} />

export const SCULPTURES: Record<SculptureKey, ComponentType<SculptureProps>> = {
  graines: Graines,
  helice: Helice,
  ondes: Ondes,
  trouNoir: TrouNoir,
  ingenuity: Ingenuity,
  webb: Webb,
  fusion: Fusion,
  relief: Relief,
  grillePain: GrillePain,
  eoliennes: Eoliennes,
  ozone: Ozone,
  neurones: Neurones,
}

// spin : la sculpture tourne sur elle-même. Sinon, elle garde sa face tournée vers le visiteur.
// lourd : un fichier à télécharger, qu'on ne charge qu'à l'approche de la pièce.
export const META: Record<SculptureKey, { spin: boolean; lourd?: boolean }> = {
  graines: { spin: false },
  helice: { spin: true },
  ondes: { spin: false },
  trouNoir: { spin: false },
  ingenuity: { spin: true, lourd: true },
  webb: { spin: true, lourd: true },
  fusion: { spin: true },
  relief: { spin: false },
  grillePain: { spin: true },
  eoliennes: { spin: false },
  ozone: { spin: false },
  neurones: { spin: true },
}
