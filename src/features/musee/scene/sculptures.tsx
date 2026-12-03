import { useMemo, useRef, type ComponentType } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Color, MeshBasicMaterial, Quaternion, ShaderMaterial, SphereGeometry, type Group } from 'three'
import type { SculptureKey } from '../data/pieces'
import { SIGNAL, type SculptureProps } from './commun'
import Maquette from './Maquette'

// Ce que contient chaque sphère du musée. Toutes les pièces sont de vrais modèles 3D, sauf une :
// faits dans Blender par un script (un fichier .glb dans public/models/), ou publiés par la NASA.
// Ils passent par <Maquette>, qui les centre, les met à l'échelle et les fait s'effacer comme un souvenir.
// Pour en ajouter un : poser le .glb dans public/models/, écrire une ligne ici, l'inscrire dans SCULPTURES et META.
// L'exception est le trou noir : un jeu de lumière, dessiné par un shader.

const SPHERE = new SphereGeometry(1, 18, 12)
const ENVERS = new Quaternion()

// 2008, la réserve mondiale de semences : l'entrée du Svalbard, modelée dans Blender.
// Une maquette sur son socle de neige : on la penche vers le visiteur, et elle pivote sur elle-même.
const Graines = ({ body, live }: SculptureProps) => <Maquette url="/models/semences.glb" body={body} incline={0.5} tourne={0.16} live={live} />

// 2012, CRISPR-Cas9 : l'ADN, la protéine qui le saisit et l'ARN guide, modelés dans Blender.
const Helice = ({ body }: SculptureProps) => <Maquette url="/models/crispr.glb" rotation={[0, 0, 0]} body={body} />

// 2015, les ondes gravitationnelles : deux trous noirs creusent la toile de l'espace-temps et la font onduler, modelés dans Blender.
const Ondes = ({ body, live }: SculptureProps) => <Maquette url="/models/ondes.glb" body={body} incline={0.55} tourne={0.18} live={live} />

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
  // L'anneau est une image plate : il fait toujours face à la caméra, même quand elle tourne autour de la pièce.
  const face = useRef<Group>(null)
  useFrame((state) => {
    anneau.uniforms.uFade.value = fade.current
    if (live.current) anneau.uniforms.uTime.value = state.clock.elapsedTime
    const groupe = face.current
    if (groupe?.parent) groupe.quaternion.copy(groupe.parent.getWorldQuaternion(ENVERS).invert()).multiply(state.camera.quaternion)
  })
  return (
    <group ref={face}>
      <mesh geometry={SPHERE} material={ombre} scale={0.3} />
      <mesh material={anneau}>
        <planeGeometry args={[2.2, 2.2]} />
      </mesh>
    </group>
  )
}

// 2022, l'ignition : la cible en or du National Ignition Facility, sa capsule et ses faisceaux laser, modelées dans Blender.
const Fusion = ({ body }: SculptureProps) => <Maquette url="/models/fusion.glb" rotation={[0.12, 0, 0]} body={body} />

// 2029, la carte des fonds marins : un bloc de fond océanique et le drone à voile qui le sonde, modelés dans Blender.
const Relief = ({ body, live }: SculptureProps) => <Maquette url="/models/abysses.glb" body={body} incline={0.42} tourne={0.14} live={live} />

// 2033, le grille-pain réparable : un vrai modèle, fait dans Blender (tools/blender/pieces/grille_pain.py).
const GrillePain = ({ body }: SculptureProps) => <Maquette url="/models/grille-pain.glb" rotation={[0.18, -0.5, 0]} body={body} />

// 2036, la fin du charbon : la centrale éteinte, ses éoliennes et ses panneaux solaires, modelés dans Blender.
const Eoliennes = ({ body, live }: SculptureProps) => <Maquette url="/models/charbon.glb" body={body} incline={0.36} tourne={0.15} live={live} />

// 2040, le ciel est réparé : la Terre vue du pôle Sud, sa couche d'ozone et le trou refermé par une pièce cousue, modelés dans Blender.
const Ozone = ({ body }: SculptureProps) => <Maquette url="/models/ozone.glb" rotation={[0, 0, 0]} body={body} />

// 2046, la mémoire : des neurones, leurs dendrites et leurs synapses, modelés dans Blender.
const Neurones = ({ body }: SculptureProps) => <Maquette url="/models/memoire.glb" rotation={[0, 0, 0]} body={body} />

// 2016, la bactérie qui mange le plastique : une bouteille rongée, modelée dans Blender.
const Plastique = ({ body }: SculptureProps) => <Maquette url="/models/plastique.glb" rotation={[0.1, 0, 0.12]} body={body} />

// 2021 et 2022 : de vraies maquettes, publiées par la NASA (github.com/nasa/NASA-3D-Resources).
const Ingenuity = () => <Maquette url="/models/ingenuity.glb" />
// Vu d'en haut, il pivote sur lui-même : on voit toujours le miroir doré posé sur le pare-soleil, jamais le dessous.
const Webb = ({ live }: SculptureProps) => <Maquette url="/models/webb.glb" incline={0.8} tourne={0.2} live={live} />

// 2008 : modelé dans Blender (public/models/gendbuntu.glb).
const Gendbuntu = ({ body, live }: SculptureProps) => <Maquette url="/models/gendbuntu.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2016 : modelé dans Blender (public/models/software-heritage.glb).
const SoftwareHeritage = ({ body, live }: SculptureProps) => <Maquette url="/models/software-heritage.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2026 : modelé dans Blender (public/models/riemann.glb).
const Riemann = ({ body, live }: SculptureProps) => <Maquette url="/models/riemann.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2014 : modelé dans Blender (public/models/philae.glb).
const Philae = ({ body, live }: SculptureProps) => <Maquette url="/models/philae.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2026 : modelé dans Blender (public/models/artemis.glb).
const Artemis = ({ body, live }: SculptureProps) => <Maquette url="/models/artemis.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2024 : modelé dans Blender (public/models/notre-dame.glb).
const NotreDame = ({ body, live }: SculptureProps) => <Maquette url="/models/notre-dame.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2007 : modelé dans Blender (public/models/nuit-info.glb).
const NuitInfo = ({ body, live }: SculptureProps) => <Maquette url="/models/nuit-info.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2024 : modelé dans Blender (public/models/exosquelette.glb).
const Exosquelette = ({ body, live }: SculptureProps) => <Maquette url="/models/exosquelette.glb" body={body} incline={0.12} tourne={0.16} live={live} />

// 2013 : modelé dans Blender (public/models/plantnet.glb).
const Plantnet = ({ body, live }: SculptureProps) => <Maquette url="/models/plantnet.glb" body={body} incline={0.34} tourne={0.16} live={live} />

// 2017 : modelé dans Blender (public/models/piscine.glb).
const Piscine = ({ body, live }: SculptureProps) => <Maquette url="/models/piscine.glb" body={body} incline={0.34} tourne={0.16} live={live} />

export const SCULPTURES: Record<SculptureKey, ComponentType<SculptureProps>> = {
  graines: Graines,
  helice: Helice,
  ondes: Ondes,
  plastique: Plastique,
  trouNoir: TrouNoir,
  ingenuity: Ingenuity,
  webb: Webb,
  fusion: Fusion,
  relief: Relief,
  grillePain: GrillePain,
  eoliennes: Eoliennes,
  ozone: Ozone,
  neurones: Neurones,
  gendbuntu: Gendbuntu,
  softwareHeritage: SoftwareHeritage,
  riemann: Riemann,
  philae: Philae,
  artemis: Artemis,
  notreDame: NotreDame,
  nuitInfo: NuitInfo,
  exosquelette: Exosquelette,
  plantnet: Plantnet,
  piscine: Piscine,
}

// spin : la sculpture tourne sur elle-même. Sinon, elle garde sa face tournée vers le visiteur.
// lourd : un fichier à télécharger, qu'on ne charge qu'à l'approche de la pièce.
export const META: Record<SculptureKey, { spin: boolean; lourd?: boolean }> = {
  graines: { spin: false, lourd: true },
  helice: { spin: true, lourd: true },
  ondes: { spin: false, lourd: true },
  plastique: { spin: true, lourd: true },
  trouNoir: { spin: false },
  ingenuity: { spin: true, lourd: true },
  webb: { spin: false, lourd: true },
  fusion: { spin: true, lourd: true },
  relief: { spin: false, lourd: true },
  grillePain: { spin: true, lourd: true },
  eoliennes: { spin: false, lourd: true },
  ozone: { spin: false, lourd: true },
  neurones: { spin: true, lourd: true },
  gendbuntu: { spin: false, lourd: true },
  softwareHeritage: { spin: false, lourd: true },
  riemann: { spin: false, lourd: true },
  philae: { spin: false, lourd: true },
  artemis: { spin: false, lourd: true },
  notreDame: { spin: false, lourd: true },
  nuitInfo: { spin: false, lourd: true },
  exosquelette: { spin: false, lourd: true },
  plantnet: { spin: false, lourd: true },
  piscine: { spin: false, lourd: true },
}
