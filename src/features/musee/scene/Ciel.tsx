import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, MathUtils, ShaderMaterial, Vector3, type HemisphereLight } from 'three'
import { useQuality } from '../../../lib/quality'
import { anneeA } from '../data/stops'
import { tronconDe } from '../decor'
import { EPOQUES, epoqueDe, type Epoque } from '../epoques'
import { gallery, trajet } from '../trajet'
import { droiteA, LONGUEUR, poseA } from '../voie'
import { PAPER, prng } from './commun'

// Le ciel de la réserve : les étoiles, qui s'étirent en traits de lumière quand l'embarcation accélère,
// l'air de chaque époque (poussière d'archives, étoiles proches, graines, lanternes), et la teinte de l'obscurité.

const HAUT = new Vector3(0, 1, 0)

// Les étoiles. Chacune est dessinée deux fois : un point, visible à l'arrêt, et un trait de même origine,
// dont l'autre bout part vers l'avant quand on roule. À grande vitesse, le ciel devient un faisceau de lignes
// qui convergent droit devant, comme un passage en vitesse lumière au cinéma.
export function Etoiles() {
  const tier = useQuality((s) => s.tier)
  const { points, traits, matiere } = useMemo(() => {
    const random = prng(2006)
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    const lointaines = tier === 'low' ? 900 : 2600
    const proches = tier === 'low' ? 350 : 1100
    const total = lointaines + proches
    const xyz = new Float32Array(total * 3)
    for (let i = 0; i < lointaines; i++) {
      // Un grand manchon autour de la voie : jamais à moins de 35 mètres.
      const angle = random() * Math.PI * 2
      const rayon = 35 + 90 * Math.sqrt(random())
      xyz.set([Math.cos(angle) * rayon, Math.sin(angle) * rayon * 0.6 + 8, 40 - random() * (LONGUEUR + 90)], i * 3)
    }
    for (let i = lointaines; i < total; i++) {
      // Plus près, tout autour des rails : ce sont elles qui filent le plus vite.
      const d = random() * LONGUEUR
      poseA(d, position, direction)
      droiteA(d, droite)
      const angle = random() * Math.PI * 2
      const rayon = 9 + 24 * random()
      position.addScaledVector(droite, Math.cos(angle) * rayon).addScaledVector(HAUT, Math.sin(angle) * rayon * 0.7 + 3)
      xyz.set([position.x, position.y, position.z], i * 3)
    }
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(xyz, 3))

    // Deux sommets par étoile pour le trait : la tête (aBout = 0) et la queue (aBout = 1).
    const doubles = new Float32Array(total * 6)
    const bouts = new Float32Array(total * 2)
    const graines = new Float32Array(total * 2)
    for (let i = 0; i < total; i++) {
      doubles.set(xyz.subarray(i * 3, i * 3 + 3), i * 6)
      doubles.set(xyz.subarray(i * 3, i * 3 + 3), i * 6 + 3)
      bouts[i * 2 + 1] = 1
      graines[i * 2] = graines[i * 2 + 1] = random()
    }
    const traits = new BufferGeometry()
    traits.setAttribute('position', new BufferAttribute(doubles, 3))
    traits.setAttribute('aBout', new BufferAttribute(bouts, 1))
    traits.setAttribute('aSeed', new BufferAttribute(graines, 1))

    const matiere = new ShaderMaterial({
      uniforms: { uTrainee: { value: new Vector3() }, uForce: { value: 0 }, uColor: { value: new Color(PAPER) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uTrainee;
        attribute float aBout;
        attribute float aSeed;
        varying float vAlpha;
        void main() {
          vec3 p = position + uTrainee * aBout * (0.35 + 0.65 * aSeed);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          vAlpha = (1.0 - aBout) * (0.35 + 0.65 * aSeed);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uForce;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(uColor, vAlpha * uForce);
          #include <colorspace_fragment>
        }`,
    })
    return { points, traits, matiere }
  }, [tier])

  useEffect(
    () => () => {
      points.dispose()
      traits.dispose()
      matiere.dispose()
    },
    [points, traits, matiere],
  )

  const outils = useMemo(() => ({ position: new Vector3(), direction: new Vector3() }), [])
  useFrame(() => {
    // En pause, plus aucun effet de vitesse.
    const vitesse = useQuality.getState().paused ? 0 : trajet.v
    poseA(trajet.d, outils.position, outils.direction)
    // La traînée part vers l'avant : c'est de là que l'étoile arrive, vue de l'embarcation.
    const longueur = Math.min(30, Math.abs(vitesse) * 0.6)
    matiere.uniforms.uTrainee.value.copy(outils.direction).multiplyScalar(Math.sign(vitesse) * longueur)
    matiere.uniforms.uForce.value = MathUtils.smoothstep(Math.abs(vitesse), 4, 22)
  })

  return (
    <>
      <points geometry={points} frustumCulled={false}>
        <pointsMaterial color={PAPER} size={1.6} sizeAttenuation={false} transparent opacity={0.3} depthWrite={false} fog={false} toneMapped={false} />
      </points>
      <lineSegments geometry={traits} material={matiere} frustumCulled={false} />
    </>
  )
}

// L'air d'une époque : des grains qui flottent le long de son tronçon de voie.
function Air({ epoque }: { epoque: Epoque }) {
  const tier = useQuality((s) => s.tier)
  const dpr = useThree((s) => s.viewport.dpr)
  const { geometry, material } = useMemo(() => {
    const random = prng(epoque.debut)
    const total = Math.round(epoque.air.grains * (tier === 'low' ? 0.4 : 1))
    const [debut, fin] = tronconDe(epoque)
    const positions = new Float32Array(total * 3)
    const graines = new Float32Array(total)
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    for (let i = 0; i < total; i++) {
      const d = debut + (fin - debut) * random()
      poseA(d, position, direction)
      droiteA(d, droite)
      position.addScaledVector(droite, (random() * 2 - 1) * 16)
      positions.set([position.x, random() * 13 - 2, position.z], i * 3)
      graines[i] = random()
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aSeed', new BufferAttribute(graines, 1))
    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScale: { value: epoque.air.taille },
        uColor: { value: new Color(epoque.accent) },
        uColor2: { value: new Color(epoque.second) },
        uDerive: { value: new Vector3(...epoque.air.derive) },
        uScintille: { value: epoque.air.scintille },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScale;
        uniform vec3 uDerive;
        uniform float uScintille;
        attribute float aSeed;
        varying float vAlpha;
        varying float vTon;
        void main() {
          float t = uTime * (0.6 + 0.8 * aSeed);
          vec3 p = position;
          // Un grain sur trois prend la seconde couleur de l'époque.
          vTon = step(0.66, fract(aSeed * 7.31));
          // Chaque grain monte ou descend dans une bande de treize mètres, puis recommence.
          p.y = mod(position.y + 2.0 + uDerive.y * t, 13.0) - 2.0;
          // Et il se balance d'un côté à l'autre, comme porté par un courant d'air.
          p.x += sin(t * 0.5 + aSeed * 31.0) * uDerive.x;
          p.z += cos(t * 0.4 + aSeed * 17.0) * uDerive.x * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (0.45 + aSeed) / -mv.z;
          float scintillement = mix(1.0, 0.5 + 0.5 * sin(uTime * (1.5 + 3.0 * aSeed) + aSeed * 40.0), uScintille);
          float bande = smoothstep(-2.0, -0.5, p.y) * (1.0 - smoothstep(9.5, 11.0, p.y));
          vAlpha = bande * scintillement * (0.3 + 0.5 * aSeed) * (1.0 - smoothstep(34.0, 68.0, -mv.z));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uColor2;
        varying float vAlpha;
        varying float vTon;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c);
          if (d > 0.25) discard;
          gl_FragColor = vec4(mix(uColor, uColor2, vTon), vAlpha * (1.0 - smoothstep(0.02, 0.25, d)));
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [epoque, tier])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  useFrame((state) => {
    material.uniforms.uScale.value = epoque.air.taille * dpr
    if (!useQuality.getState().paused) material.uniforms.uTime.value = state.clock.elapsedTime
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

// L'air des quatre époques. En mode sobre, il y en a moins, mais il y en a.
export function Airs() {
  return (
    <>
      {EPOQUES.map((epoque) => (
        <Air key={epoque.cle} epoque={epoque} />
      ))}
    </>
  )
}

// La couleur change doucement d'une époque à l'autre : le fond et le brouillard prennent sa teinte sombre,
// et une lumière d'ambiance prend ses deux couleurs (l'une vient du ciel, l'autre du sol).
// Tout ce qui est éclairé, les pièces, les socles et le décor, se colore avec elle.
const ecart = (a: Color, b: Color) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)

export function Teinte() {
  const scene = useThree((s) => s.scene)
  const lumiere = useRef<HemisphereLight>(null)
  const cibles = useMemo(() => ({ fond: new Color(), ciel: new Color(), sol: new Color() }), [])
  useFrame((state, delta) => {
    const epoque = epoqueDe(anneeA(gallery.focus))
    cibles.fond.set(epoque.fond)
    cibles.ciel.set(epoque.accent)
    cibles.sol.set(epoque.second)
    const fond = scene.background
    const lampe = lumiere.current
    if (!(fond instanceof Color)) return
    if (fond.equals(cibles.fond) && (!lampe || (lampe.color.equals(cibles.ciel) && lampe.groundColor.equals(cibles.sol)))) return
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 1.4)
    fond.lerp(cibles.fond, k)
    lampe?.color.lerp(cibles.ciel, k)
    lampe?.groundColor.lerp(cibles.sol, k)
    // On juge l'arrivée sur les trois couleurs à la fois : le fond, très sombre, a l'air arrivé bien avant la lumière.
    const reste = ecart(fond, cibles.fond) + (lampe ? ecart(lampe.color, cibles.ciel) + ecart(lampe.groundColor, cibles.sol) : 0)
    if (reste > 0.004) {
      // En rendu à la demande, on redemande une image jusqu'à ce que la teinte soit arrivée.
      state.invalidate()
    } else {
      fond.copy(cibles.fond)
      lampe?.color.copy(cibles.ciel)
      lampe?.groundColor.copy(cibles.sol)
    }
    // Le brouillard a toujours la couleur du fond, y compris à l'arrivée.
    scene.fog?.color.copy(fond)
  })
  return <hemisphereLight ref={lumiere} args={[EPOQUES[0].accent, EPOQUES[0].second, 0.85]} />
}
