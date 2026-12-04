import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  type Group,
  type Mesh,
  type Vector3,
} from 'three'
import ErrorBoundary from '../../../components/ErrorBoundary'
import { useQuality } from '../../../lib/quality'
import type { Stop } from '../data/stops'
import { epoqueDe } from '../epoques'
import { gallery } from '../trajet'
import { useVisit } from '../state'
import { ecrire, PAPER, prng, SCULPT_Y, SIGNAL, SPHERE, textures } from './commun'
import { META, SCULPTURES } from './sculptures'

const SOCLE = new CylinderGeometry(0.5, 0.56, 0.95, 48)
const ANNEAU = new TorusGeometry(0.5, 0.011, 8, 72)
const HALO = new CircleGeometry(1.7, 48)
const VERRE = new SphereGeometry(SPHERE, 48, 32)
// Le faisceau d'un projecteur : un cône ouvert, étroit en haut, qui s'élargit jusqu'au socle.
const FAISCEAU = new CylinderGeometry(0.1, 1.05, 4.4, 40, 1, true)
const PLAQUE = new PlaneGeometry(0.44, 0.165)
const socleMaterial = new MeshStandardMaterial({ color: '#131317', roughness: 0.5, metalness: 0.3 })
const PAPER_C = new Color(PAPER)
const SIGNAL_C = new Color(SIGNAL)
const TERNE_C = new Color('#6f6f76')
const teinte = new Color()

// Le verre d'une sphère : presque invisible de face, lumineux sur les bords, avec un reflet.
const verreMaterial = () =>
  new ShaderMaterial({
    uniforms: { uColor: { value: new Color(PAPER) }, uForce: { value: 0.85 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vVue;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vVue = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uForce;
      varying vec3 vNormal;
      varying vec3 vVue;
      void main() {
        vec3 n = normalize(vNormal);
        float bord = pow(1.0 - abs(dot(n, normalize(vVue))), 4.2);
        float reflet = pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5)))), 40.0);
        vec3 color = uColor * (0.012 + 0.7 * bord) + vec3(1.0) * reflet * 0.4;
        gl_FragColor = vec4(color * uForce, 1.0);
        #include <colorspace_fragment>
      }`,
  })

// État animé d'une pièce, partagé avec sa poussière. n = netteté lissée, pop = élan au moment de l'ancrage.
type Anim = { n: number; pop: number; gone: number; etat: string }

// Une réussite dans la Réserve : un socle, une grande sphère de verre, et la pièce à l'intérieur.
// Pour un souvenir du futur, c'est ici que la sphère ternit et que son contenu part en poussière
// quand la netteté baisse, et que tout se reforme d'un coup quand le visiteur l'ancre.
export default function Exhibit({
  stop,
  index,
  position,
  rotationY,
  socle = true,
}: {
  stop: Extract<Stop, { kind: 'piece' }>
  index: number
  position: Vector3
  rotationY: number
  // Faux quand le socle modelé (scene/Mobilier.tsx) a pris la place du cylindre.
  socle?: boolean
}) {
  const piece = stop.piece
  const souvenir = piece.kind === 'souvenir'
  // La couleur de l'époque de la pièce : son projecteur et sa flaque de lumière la prennent, adoucie de blanc.
  const lumiere = useMemo(() => new Color(epoqueDe(piece.year).accent).lerp(PAPER_C, 0.45), [piece.year])
  const tier = useQuality((s) => s.tier)
  const invalidate = useThree((s) => s.invalidate)
  const flotte = useRef<Group>(null)
  const live = useRef(false)
  const fade = useRef(1)
  const loupe = useRef(0)
  const anim = useRef<Anim>({ n: 1, pop: 0, gone: 1, etat: souvenir ? 'fragile' : 'archive' })

  const m = useMemo(
    () => ({
      // alphaHash : la matière se troue grain par grain quand l'opacité baisse, sans souci de tri.
      body: new MeshStandardMaterial({ color: PAPER, roughness: 0.4, metalness: 0.05, alphaHash: souvenir }),
      accent: new MeshStandardMaterial({ color: SIGNAL, emissive: SIGNAL, emissiveIntensity: 1.1, roughness: 0.45, alphaHash: souvenir }),
      verre: verreMaterial(),
      anneau: new MeshBasicMaterial({ color: PAPER, toneMapped: false }),
      halo: new MeshBasicMaterial({
        map: textures().radial,
        color: PAPER,
        transparent: true,
        opacity: 0.16,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
      // Lumineux en haut, il s'éteint en descendant vers la pièce.
      faisceau: new MeshBasicMaterial({
        map: textures().vertical,
        color: PAPER,
        transparent: true,
        opacity: 0.07,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
      plaque: new MeshBasicMaterial({ map: ecrire(String(piece.year), true), transparent: true, toneMapped: false }),
    }),
    [souvenir, piece.year],
  )
  useEffect(
    () => () => {
      m.plaque.map?.dispose()
      Object.values(m).forEach((material) => material.dispose())
    },
    [m],
  )

  const Sculpture = SCULPTURES[piece.sculpture]
  const { spin, lourd } = META[piece.sculpture]
  // Une vraie maquette est un fichier à télécharger, et des dizaines de milliers de triangles à dessiner :
  // elle n'est montée qu'à l'approche du visiteur, et retirée quand il s'est éloigné (le fichier reste en mémoire).
  const [charge, setCharge] = useState(!lourd)

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1)
    // Seules les pièces proches du regard s'animent.
    live.current = Math.abs(index - gallery.focus) < 1.6 && !useQuality.getState().paused
    if (lourd) {
      const ecart = Math.abs(index - gallery.focus)
      if (!charge && ecart < 2.4) setCharge(true)
      else if (charge && ecart > 3.4) setCharge(false)
    }

    const a = anim.current
    let cible = 1
    let etat = 'archive'
    if (souvenir) {
      const visit = useVisit.getState()
      etat = visit.etat[piece.id]
      cible = etat === 'efface' ? 0 : visit.nettete[piece.id]
    }
    if (etat !== a.etat) {
      if (etat === 'ancre') a.pop = 1
      a.etat = etat
    }
    // La netteté remonte vite (ancrage) et descend doucement (oubli).
    a.n += (cible - a.n) * (1 - Math.exp(-dt * (cible > a.n ? 10 : 2.5)))
    a.pop *= Math.exp(-dt * 3.2)
    // Quand on examine cette pièce, la vitrine s'efface et la pièce grossit un peu : on la regarde à la loupe.
    const visite = useVisit.getState()
    const loupeCible = visite.examen && visite.active === index ? 1 : 0
    loupe.current += (loupeCible - loupe.current) * (1 - Math.exp(-dt * 4))

    if (souvenir) m.body.opacity = m.accent.opacity = MathUtils.clamp(0.02 + 0.98 * Math.pow(a.n, 0.8), 0, 1)
    m.accent.emissiveIntensity = 1.1 + a.pop * 5

    // Le verre : ivoire pour une archive, il ternit avec l'oubli, il passe à l'orange une fois ancré.
    const k = 1 - Math.exp(-dt * 6)
    if (etat === 'ancre') teinte.copy(SIGNAL_C)
    else if (etat === 'efface') teinte.copy(TERNE_C)
    else teinte.copy(TERNE_C).lerp(PAPER_C, a.n)
    m.verre.uniforms.uColor.value.lerp(teinte, k)
    const force = etat === 'efface' ? 0.2 : etat === 'ancre' ? 1 : 0.35 + 0.4 * a.n
    m.verre.uniforms.uForce.value += (force * (1 - 0.8 * loupe.current) + a.pop * 1.2 - m.verre.uniforms.uForce.value) * k

    // Anneau et halo au sol suivent le même code couleur.
    teinte.copy(etat === 'ancre' ? SIGNAL_C : PAPER_C).multiplyScalar(etat === 'efface' ? 0.12 : 1)
    m.anneau.color.lerp(teinte, k)
    m.plaque.color.lerp(teinte, k)
    // Le projecteur et sa flaque : orange une fois ancré, sinon à la couleur de l'époque.
    if (etat !== 'ancre') teinte.copy(lumiere).multiplyScalar(etat === 'efface' ? 0.12 : 1)
    m.halo.color.lerp(teinte, k)
    m.halo.opacity = (etat === 'ancre' ? 0.3 : 0.2) + a.pop * 0.4
    m.faisceau.color.lerp(teinte, k)
    m.faisceau.opacity = (etat === 'efface' ? 0.02 : 0.09) + a.pop * 0.25 + loupe.current * 0.05

    const float = flotte.current
    if (float) {
      if (live.current) {
        float.position.y = SCULPT_Y + Math.sin(state.clock.elapsedTime * 0.8 + index) * 0.03
        if (spin) float.rotation.y += dt * 0.28
      }
      float.scale.setScalar(0.62 * (1 + a.pop * 0.16 + loupe.current * 0.08))
    }
    // En rendu à la demande, on redessine tant que l'animation n'est pas finie.
    if (Math.abs(cible - a.n) > 0.002 || a.pop > 0.01 || Math.abs(loupeCible - loupe.current) > 0.002) invalidate()
  })

  return (
    // Tournée vers la station : la face de la pièce regarde l'embarcation à l'arrêt.
    <group position={position} rotation-y={rotationY}>
      {socle && <mesh geometry={SOCLE} material={socleMaterial} position-y={0.475} />}
      <mesh geometry={ANNEAU} material={m.anneau} position-y={0.955} rotation-x={Math.PI / 2} />
      <mesh geometry={HALO} material={m.halo} position-y={0.014} rotation-x={-Math.PI / 2} />
      {/* La plaque de l'année, face à l'embarcation, et le faisceau du projecteur (sauf en mode sobre). */}
      <mesh geometry={PLAQUE} material={m.plaque} position={[0, 0.6, 0.545]} rotation-x={-0.063} />
      {tier !== 'low' && <mesh geometry={FAISCEAU} material={m.faisceau} position-y={0.95 + 2.2} />}
      <group ref={flotte} position-y={SCULPT_Y} scale={0.62}>
        {/* Le temps qu'une maquette arrive, la sphère reste vide : le reste de la scène ne s'arrête pas. */}
        {/* Une maquette qui ne se charge pas (fichier absent ou abîmé) laisse sa sphère vide, sans arrêter la scène. */}
        <ErrorBoundary fallback={<Attente />}>
          <Suspense fallback={<Attente />}>{charge && <Sculpture body={m.body} accent={m.accent} live={live} fade={fade} />}</Suspense>
        </ErrorBoundary>
      </group>
      <mesh geometry={VERRE} material={m.verre} position-y={SCULPT_Y} />
      {souvenir && tier !== 'low' && <Poussiere key={tier} count={tier === 'high' ? 520 : 240} anim={anim} />}
    </group>
  )
}

// Pendant qu'une maquette se télécharge : un petit polyèdre en fil de fer tourne dans la sphère,
// pour qu'elle ne paraisse pas vide.
const ATTENTE = new IcosahedronGeometry(0.34, 1)
const attenteMaterial = new MeshBasicMaterial({ color: PAPER, wireframe: true, transparent: true, opacity: 0.35, toneMapped: false })

function Attente() {
  const ref = useRef<Mesh>(null)
  useFrame((state, delta) => {
    if (!ref.current) return
    ref.current.rotation.y += Math.min(delta, 0.1) * 0.9
    ref.current.rotation.x += Math.min(delta, 0.1) * 0.4
    // En rendu à la demande, il faut redemander une image tant que le téléchargement dure.
    state.invalidate()
  })
  return <mesh ref={ref} geometry={ATTENTE} material={attenteMaterial} />
}

// La poussière d'un souvenir qui s'efface : plus la netteté baisse, plus elle s'échappe.
export function Poussiere({ count, anim }: { count: number; anim: { current: Anim } }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const { geometry, material } = useMemo(() => {
    const random = prng(count)
    const position = new Float32Array(count * 3)
    const direction = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const u = random() * 2 - 1
      const theta = random() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      const radius = 0.2 + random() * 0.5
      position.set([s * Math.cos(theta) * radius, u * radius, s * Math.sin(theta) * radius], i * 3)
      direction.set([s * Math.cos(theta), u * 0.5 + 0.5, s * Math.sin(theta)], i * 3)
      seed[i] = random()
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('aDir', new BufferAttribute(direction, 3))
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1))
    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLoss: { value: 0 },
        uGone: { value: 1 },
        uScale: { value: 26 },
        uColor: { value: new Color(PAPER) },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uLoss;
        uniform float uGone;
        uniform float uScale;
        attribute vec3 aDir;
        attribute float aSeed;
        varying float vAlpha;
        void main() {
          // Chaque grain naît près de la sculpture, dérive vers l'extérieur et vers le haut, puis recommence.
          float life = fract(aSeed * 7.31 + uTime * (0.05 + 0.08 * aSeed));
          vec3 p = position + aDir * life * (0.45 + 1.2 * uLoss);
          p.y += life * life * (0.4 + 0.8 * uLoss);
          p.x += sin(uTime * 0.7 + aSeed * 40.0) * 0.06 * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (0.5 + aSeed) * (1.0 - 0.5 * life) / -mv.z;
          vAlpha = smoothstep(0.0, 0.12, life) * (1.0 - life) * uLoss * uGone;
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
  }, [count])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame((state, delta) => {
    const a = anim.current
    const u = material.uniforms
    const dt = Math.min(delta, 0.1)
    u.uTime.value = state.clock.elapsedTime
    u.uScale.value = 26 * dpr
    // Un souvenir intact laisse déjà échapper un peu de poussière : il est fragile. Ancré, plus rien.
    const perte = a.etat === 'ancre' ? 0 : a.etat === 'efface' ? 1 : 0.14 + 0.86 * (1 - a.n)
    u.uLoss.value += (perte - u.uLoss.value) * (1 - Math.exp(-dt * 4))
    // Une fois le souvenir effacé, la poussière finit par se dissiper.
    a.gone += ((a.etat === 'efface' ? 0 : 1) - a.gone) * (1 - Math.exp(-dt * 0.45))
    u.uGone.value = a.gone
  })

  return <points geometry={geometry} material={material} position-y={SCULPT_Y} frustumCulled={false} />
}
