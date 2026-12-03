import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BoxGeometry, CanvasTexture, Color, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type InstancedMesh } from 'three'
import { useQuality } from '../../../lib/quality'
import { ANNEES, DEBUT, FIN, MAINTENANT, SOUVENIRS, stationDe, STOPS } from '../data/stops'
import { useVisit, type Etat } from '../state'
import { trajet } from '../trajet'
import { distanceDe, DISTANCES, droiteA, poseA } from '../voie'
import { PAPER, prng, SIGNAL } from './commun'

// Les portiques : un par année, de 2006 à 2046. L'embarcation les traverse un à un, on sent le temps défiler.
// Ceux des stations sont plus lumineux. Après 2026, il leur manque des morceaux : le futur s'efface.
// Quand un souvenir est ancré, son portique s'allume en orange.

const HAUT = new Vector3(0, 1, 0)
const DEMI = 2.3
const HAUTEUR = 3.5
// Chaque portique est un peu avant son année : à une station, l'embarcation s'arrête juste après l'avoir passé.
const RECUL = 1.8
const BARRE = new BoxGeometry()
const PANNEAU = new PlaneGeometry()
const PAPER_C = new Color(PAPER)
const SIGNAL_C = new Color(SIGNAL)

type Portique = {
  annee: number
  position: Vector3
  cap: Quaternion
  droite: Vector3
  majeur: boolean
  eclat: number
  // Montant gauche, montant droit, traverse : présents ou non.
  morceaux: boolean[]
}

function construire(): Portique[] {
  const random = prng(DEBUT)
  const direction = new Vector3()
  const cible = new Vector3()
  const base = new Matrix4()
  const portiques: Portique[] = []
  for (let annee = DEBUT; annee <= FIN; annee++) {
    const position = new Vector3()
    const droite = new Vector3()
    const d = Math.max(0, distanceDe(stationDe(annee)) - RECUL)
    poseA(d, position, direction)
    droiteA(d, droite)
    base.lookAt(position, cible.copy(position).add(direction), HAUT)
    const majeur = ANNEES.includes(annee)
    const oubli = Math.max(0, (annee - MAINTENANT) / (FIN - MAINTENANT))
    const morceaux = [0, 1, 2].map(() => majeur || random() > 0.6 * oubli)
    // Juste après une station, le montant de droite passerait entre le visiteur et la pièce : on l'enlève.
    if (STOPS.some((stop, k) => stop.kind === 'piece' && d > DISTANCES[k] - 0.5 && d < DISTANCES[k] + 5)) morceaux[1] = false
    portiques.push({
      annee,
      position,
      cap: new Quaternion().setFromRotationMatrix(base),
      droite,
      majeur,
      eclat: (majeur ? 0.8 : 0.3) * (1 - 0.55 * oubli),
      morceaux,
    })
  }
  return portiques
}

// L'année, écrite en blanc sur fond transparent : la couleur vient de la matière.
function ecrire(annee: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.font = '600 58px ui-monospace, "Cascadia Code", "SF Mono", Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    ctx.fillText(String(annee), 128, 52)
  }
  return texture
}

// La couleur d'un portique : orange pour le présent et pour un souvenir ancré, éteint pour un souvenir effacé.
function couleurDe(portique: Portique, etat: Etat | undefined, sortie: Color) {
  if (portique.annee === MAINTENANT || etat === 'ancre') return sortie.copy(SIGNAL_C).multiplyScalar(0.95)
  if (etat === 'efface') return sortie.copy(PAPER_C).multiplyScalar(0.05)
  return sortie.copy(PAPER_C).multiplyScalar(portique.eclat)
}

export default function Portiques() {
  const tier = useQuality((s) => s.tier)
  const etat = useVisit((s) => s.etat)
  const invalidate = useThree((s) => s.invalidate)
  const ref = useRef<InstancedMesh>(null)

  const { portiques, barres, panneaux } = useMemo(() => {
    const portiques = construire()
    // Chaque barre lumineuse : à quel portique elle appartient, et où elle est posée.
    const barres: { portique: number; matrice: Matrix4 }[] = []
    const montant = new Vector3(0.05, HAUTEUR, 0.05)
    const traverse = new Vector3(DEMI * 2 + 0.05, 0.05, 0.05)
    portiques.forEach((p, i) => {
      const poser = (lateral: number, hauteur: number, echelle: Vector3) =>
        barres.push({
          portique: i,
          matrice: new Matrix4().compose(p.position.clone().addScaledVector(p.droite, lateral).addScaledVector(HAUT, hauteur), p.cap, echelle),
        })
      if (p.morceaux[0]) poser(-DEMI, HAUTEUR / 2, montant)
      if (p.morceaux[1]) poser(DEMI, HAUTEUR / 2, montant)
      if (p.morceaux[2]) poser(0, HAUTEUR, traverse)
    })
    // L'année au-dessus de la traverse, face à l'embarcation qui arrive. En mode sobre : seulement les stations.
    const panneaux = portiques
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.majeur || tier !== 'low')
      .map(({ p, i }) => ({
        portique: i,
        position: p.position.clone().addScaledVector(HAUT, HAUTEUR + (p.majeur ? 0.42 : 0.28)),
        cap: p.cap,
        largeur: p.majeur ? 1.5 : 0.85,
        matiere: new MeshBasicMaterial({ map: ecrire(p.annee), transparent: true, depthWrite: false, toneMapped: false }),
      }))
    return { portiques, barres, panneaux }
  }, [tier])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    barres.forEach(({ matrice }, i) => mesh.setMatrixAt(i, matrice))
    mesh.instanceMatrix.needsUpdate = true
  }, [barres])

  // Les couleurs suivent l'état des souvenirs.
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const etatDe = (annee: number) => {
      const piece = SOUVENIRS.find((souvenir) => souvenir.year === annee)
      return piece ? etat[piece.id] : undefined
    }
    const couleur = new Color()
    barres.forEach(({ portique }, i) => mesh.setColorAt(i, couleurDe(portiques[portique], etatDe(portiques[portique].annee), couleur)))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    panneaux.forEach(({ portique, matiere }) => couleurDe(portiques[portique], etatDe(portiques[portique].annee), matiere.color))
    invalidate()
  }, [barres, panneaux, portiques, etat, invalidate])

  // À l'arrêt, les portiques s'estompent : la place est à la pièce et à son cartel.
  const force = useRef(1)
  useFrame((state, delta) => {
    const mesh = ref.current
    const cible = Math.abs(trajet.v) > 0.3 ? 1 : 0.35
    if (!mesh || Math.abs(cible - force.current) < 0.005) return
    force.current += (cible - force.current) * (1 - Math.exp(-Math.min(delta, 0.1) * 3))
    ;(mesh.material as MeshBasicMaterial).opacity = force.current
    for (const { matiere } of panneaux) matiere.opacity = force.current
    state.invalidate()
  })

  useEffect(
    () => () =>
      panneaux.forEach(({ matiere }) => {
        matiere.map?.dispose()
        matiere.dispose()
      }),
    [panneaux],
  )

  return (
    <>
      <instancedMesh ref={ref} args={[BARRE, undefined, barres.length]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} transparent />
      </instancedMesh>
      {panneaux.map(({ portique, position, cap, largeur, matiere }) => (
        <mesh key={portique} geometry={PANNEAU} material={matiere} position={position} quaternion={cap} scale={[largeur, largeur * 0.375, 1]} />
      ))}
    </>
  )
}
