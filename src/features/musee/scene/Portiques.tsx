import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BoxGeometry, Color, Matrix4, MeshBasicMaterial, PlaneGeometry, Vector3, type InstancedMesh } from 'three'
import { useQuality } from '../../../lib/quality'
import { MAINTENANT, SOUVENIRS } from '../data/stops'
import { epoqueDe } from '../epoques'
import { construirePortiques, DEMI, HAUTEUR, type Portique } from '../portiques'
import { useVisit, type Etat } from '../state'
import { trajet } from '../trajet'
import { ecrire, PAPER, SIGNAL } from './commun'

// Les portiques : un par année, de 2006 à 2046. L'embarcation les traverse un à un, on sent le temps défiler.
// Ceux des stations sont plus lumineux. Après 2026, il leur manque des morceaux : le futur s'efface.
// Quand un souvenir est ancré, son portique s'allume en orange.

const HAUT = new Vector3(0, 1, 0)
const BARRE = new BoxGeometry()
const PANNEAU = new PlaneGeometry()
const PAPER_C = new Color(PAPER)
const SIGNAL_C = new Color(SIGNAL)

// La couleur d'un portique : orange pour le présent et pour un souvenir ancré, éteint pour un souvenir effacé.
export function couleurDe(portique: Portique, etat: Etat | undefined, sortie: Color) {
  if (portique.annee === MAINTENANT || etat === 'ancre') return sortie.copy(SIGNAL_C).multiplyScalar(0.95)
  if (etat === 'efface') return sortie.copy(PAPER_C).multiplyScalar(0.05)
  // Chaque portique prend la couleur de son époque, adoucie de blanc.
  return sortie.set(epoqueDe(portique.annee).accent).lerp(PAPER_C, 0.3).multiplyScalar(portique.eclat * 1.15)
}

// `barres` : dessiner les barres lumineuses. Faux quand les portiques modelés (scene/Mobilier.tsx) ont pris leur place :
// il ne reste alors ici que les années.
export default function Portiques({ barres: avecBarres = true }: { barres?: boolean }) {
  const tier = useQuality((s) => s.tier)
  const etat = useVisit((s) => s.etat)
  const invalidate = useThree((s) => s.invalidate)
  const ref = useRef<InstancedMesh>(null)

  const { portiques, barres, panneaux } = useMemo(() => {
    const portiques = construirePortiques()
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
        // Au-dessus d'une traverse modelée, plus haute que la simple barre, l'année monte d'autant.
        position: p.position.clone().addScaledVector(HAUT, HAUTEUR + (p.majeur ? 0.42 : 0.28) + (avecBarres ? 0 : 0.32)),
        cap: p.cap,
        largeur: p.majeur ? 1.5 : 0.85,
        matiere: new MeshBasicMaterial({ map: ecrire(String(p.annee)), transparent: true, depthWrite: false, toneMapped: false }),
      }))
    return { portiques, barres, panneaux }
  }, [tier, avecBarres])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    barres.forEach(({ matrice }, i) => mesh.setMatrixAt(i, matrice))
    mesh.instanceMatrix.needsUpdate = true
  }, [barres])

  // Les couleurs suivent l'état des souvenirs.
  useLayoutEffect(() => {
    const mesh = ref.current
    const etatDe = (annee: number) => {
      const piece = SOUVENIRS.find((souvenir) => souvenir.year === annee)
      return piece ? etat[piece.id] : undefined
    }
    const couleur = new Color()
    if (mesh) {
      barres.forEach(({ portique }, i) => mesh.setColorAt(i, couleurDe(portiques[portique], etatDe(portiques[portique].annee), couleur)))
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    panneaux.forEach(({ portique, matiere }) => couleurDe(portiques[portique], etatDe(portiques[portique].annee), matiere.color))
    invalidate()
  }, [barres, panneaux, portiques, etat, invalidate, avecBarres])

  // À l'arrêt, les portiques s'estompent : la place est à la pièce et à son cartel.
  const force = useRef(1)
  useFrame((state, delta) => {
    const mesh = ref.current
    const cible = Math.abs(trajet.v) > 0.3 ? 1 : 0.35
    if (Math.abs(cible - force.current) < 0.005) return
    force.current += (cible - force.current) * (1 - Math.exp(-Math.min(delta, 0.1) * 3))
    if (mesh) (mesh.material as MeshBasicMaterial).opacity = force.current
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
      {avecBarres && (
        <instancedMesh ref={ref} args={[BARRE, undefined, barres.length]} frustumCulled={false}>
          <meshBasicMaterial toneMapped={false} transparent />
        </instancedMesh>
      )}
      {panneaux.map(({ portique, position, cap, largeur, matiere }) => (
        <mesh key={portique} geometry={PANNEAU} material={matiere} position={position} quaternion={cap} scale={[largeur, largeur * 0.375, 1]} />
      ))}
    </>
  )
}
