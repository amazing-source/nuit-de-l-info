import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh, type MeshStandardMaterial, type Object3D } from 'three'
import { useQuality } from '../../../lib/quality'
import { PRESENT, SOUVENIRS, STOPS } from '../data/stops'
import { epoqueDe } from '../epoques'
import { construirePortiques, DEMI, HAUTEUR } from '../portiques'
import { useVisit } from '../state'
import { trajet } from '../trajet'
import { DISTANCES, LONGUEUR, poseA } from '../voie'
import { PAPER, prng } from './commun'
import { eclairerTout, instances } from './lots'
import { couleurDe } from './Portiques'

// Le mobilier du musée, modelé dans Blender : l'embarcation, les rails et leurs traverses (voie.glb),
// les portiques des années, les socles des pièces et leurs projecteurs (mobilier.glb).
// Tout ce qui se répète est dessiné par instances. Tant qu'un fichier n'est pas arrivé, ou s'il manque,
// la réserve garde ses formes simples : barres de lumière, tubes et cylindres.

const VOIE = '/models/voie.glb'
const MOBILIER = '/models/mobilier.glb'

const HAUT = new Vector3(0, 1, 0)
const UN = new Vector3(1, 1, 1)
const DEMI_TOUR = new Quaternion().setFromAxisAngle(HAUT, Math.PI)
const BLANC = new Color(1, 1, 1)
const PAPER_C = new Color(PAPER)
const D_PRESENT = DISTANCES[PRESENT]
// La hauteur du haut du faisceau, au-dessus du pied du socle : c'est là qu'on accroche le projecteur.
const HAUT_DU_FAISCEAU = 5.35

// Une matière qui brille : sa couleur vient de chaque copie (un portique orange, un autre bleu).
const brille = (dessin: InstancedMesh) => /^(Lueur|Lisere)/.test((dessin.material as MeshStandardMaterial).name)

function Dessins({ dessins }: { dessins: InstancedMesh[] }) {
  // Les formes et les matières appartiennent au fichier, gardé en mémoire : on ne libère que les instances.
  useEffect(() => () => dessins.forEach((dessin) => dessin.dispose()), [dessins])
  return (
    <>
      {dessins.map((dessin) => (
        <primitive key={dessin.uuid} object={dessin} />
      ))}
    </>
  )
}

// Les rails, mètre par mètre, et leurs traverses. Après 2026 : des rails plus pâles et des traverses qui manquent.
// `onWagon` reçoit l'embarcation modelée, que la caméra emmène avec elle.
export function Voie({ onWagon }: { onWagon: (wagon: Object3D) => void }) {
  const { scene } = useGLTF(VOIE)
  const dessins = useMemo(() => {
    eclairerTout(scene, 1)
    const rail = scene.getObjectByName('rail_troncon')
    const traverse = scene.getObjectByName('traverse')
    const random = prng(2026)
    const position = new Vector3()
    const direction = new Vector3()
    const cible = new Vector3()
    const base = new Matrix4()
    const tous: Matrix4[] = []
    const posees: Matrix4[] = []
    const futur: boolean[] = []
    for (let d = 0.5; d <= LONGUEUR; d += 1) {
      poseA(d, position, direction)
      base.lookAt(position, cible.copy(position).add(direction), HAUT)
      const matrice = new Matrix4().compose(position, new Quaternion().setFromRotationMatrix(base), UN)
      tous.push(matrice)
      futur.push(d > D_PRESENT)
      // Dans le futur, il manque de plus en plus de traverses.
      const avancee = Math.max(0, (d - D_PRESENT) / (LONGUEUR - D_PRESENT))
      if (random() >= 0.75 * avancee) posees.push(matrice)
    }
    const rails = rail ? instances(rail, tous) : []
    const pale = new Color(0.42, 0.42, 0.42)
    for (const dessin of rails) {
      futur.forEach((plusTard, i) => dessin.setColorAt(i, plusTard ? pale : BLANC))
      if (dessin.instanceColor) dessin.instanceColor.needsUpdate = true
    }
    return [...rails, ...(traverse ? instances(traverse, posees) : [])]
  }, [scene])

  useEffect(() => {
    const wagon = scene.getObjectByName('wagon')
    if (!wagon) return
    // Dans le fichier, les objets sont rangés côte à côte : l'embarcation revient à l'origine de son repère.
    const copie = wagon.clone()
    copie.position.set(0, 0, 0)
    onWagon(copie)
  }, [scene, onWagon])

  return <Dessins dessins={dessins} />
}

type Place = { position: Vector3; rotationY: number } | null

// Les socles, les projecteurs et les portiques. `onPret` prévient la réserve : elle retire alors ses formes simples.
export function Mobilier({ places, onPret }: { places: Place[]; onPret: () => void }) {
  const { scene } = useGLTF(MOBILIER)
  const etat = useVisit((s) => s.etat)
  const invalidate = useThree((s) => s.invalidate)

  const m = useMemo(() => {
    eclairerTout(scene, 1)
    const tour = new Quaternion()
    const pieces = places.flatMap((place, index) => (place ? [{ ...place, index }] : []))
    const auPied = pieces.map((piece) => new Matrix4().compose(piece.position, tour.clone().setFromAxisAngle(HAUT, piece.rotationY), UN))
    const enHaut = pieces.map((piece) =>
      new Matrix4().compose(piece.position.clone().addScaledVector(HAUT, HAUT_DU_FAISCEAU), tour.clone().setFromAxisAngle(HAUT, piece.rotationY), UN),
    )
    const socle = scene.getObjectByName('socle')
    const projecteur = scene.getObjectByName('projecteur')
    const socles = socle ? instances(socle, auPied) : []
    const projecteurs = projecteur ? instances(projecteur, enHaut) : []
    // La lentille de chaque projecteur prend la couleur de l'époque de sa pièce, adoucie de blanc.
    const teinte = new Color()
    for (const dessin of projecteurs.filter(brille)) {
      pieces.forEach((piece, i) => {
        const stop = STOPS[piece.index]
        if (stop.kind === 'piece') dessin.setColorAt(i, teinte.set(epoqueDe(stop.piece.year).accent).lerp(PAPER_C, 0.45))
      })
      if (dessin.instanceColor) dessin.instanceColor.needsUpdate = true
    }

    // Les portiques : deux montants et une traverse par année, quand le futur ne les a pas déjà effacés.
    const portiques = construirePortiques()
    const montants: { portique: number; matrice: Matrix4 }[] = []
    const traverses: { portique: number; matrice: Matrix4 }[] = []
    portiques.forEach((p, i) => {
      const pied = (lateral: number) => p.position.clone().addScaledVector(p.droite, lateral)
      if (p.morceaux[0]) montants.push({ portique: i, matrice: new Matrix4().compose(pied(-DEMI), p.cap, UN) })
      // Le même montant sert des deux côtés : à droite, il fait demi-tour.
      if (p.morceaux[1]) montants.push({ portique: i, matrice: new Matrix4().compose(pied(DEMI), p.cap.clone().multiply(DEMI_TOUR), UN) })
      if (p.morceaux[2]) traverses.push({ portique: i, matrice: new Matrix4().compose(p.position.clone().addScaledVector(HAUT, HAUTEUR), p.cap, UN) })
    })
    const montant = scene.getObjectByName('portique_montant')
    const traverse = scene.getObjectByName('portique_traverse')
    const lots = [
      { dessins: montant ? instances(montant, montants.map((x) => x.matrice)) : [], de: montants.map((x) => x.portique) },
      { dessins: traverse ? instances(traverse, traverses.map((x) => x.matrice)) : [], de: traverses.map((x) => x.portique) },
    ]
    // Les portiques s'estompent à l'arrêt : leurs matières doivent pouvoir devenir transparentes.
    const matieres = lots.flatMap((lot) => lot.dessins.map((dessin) => dessin.material as MeshStandardMaterial))
    for (const matiere of matieres) matiere.transparent = true
    return { fixes: [...socles, ...projecteurs], lots, portiques, matieres }
  }, [scene, places])

  useEffect(() => onPret(), [onPret])

  // La lumière de chaque portique suit son époque et l'état de son souvenir : orange une fois ancré, éteint une fois effacé.
  useLayoutEffect(() => {
    const etatDe = (annee: number) => {
      const piece = SOUVENIRS.find((souvenir) => souvenir.year === annee)
      return piece ? etat[piece.id] : undefined
    }
    const couleur = new Color()
    for (const { dessins, de } of m.lots) {
      for (const dessin of dessins.filter(brille)) {
        de.forEach((portique, i) => dessin.setColorAt(i, couleurDe(m.portiques[portique], etatDe(m.portiques[portique].annee), couleur)))
        if (dessin.instanceColor) dessin.instanceColor.needsUpdate = true
      }
    }
    invalidate()
  }, [m, etat, invalidate])

  // À l'arrêt, les portiques s'estompent : la place est à la pièce et à son cartel.
  const force = useRef(1)
  useFrame((state, delta) => {
    const cible = Math.abs(trajet.v) > 0.3 ? 1 : 0.35
    if (Math.abs(cible - force.current) < 0.005 || useQuality.getState().paused) return
    force.current += (cible - force.current) * (1 - Math.exp(-Math.min(delta, 0.1) * 3))
    for (const matiere of m.matieres) matiere.opacity = force.current
    state.invalidate()
  })

  return (
    <>
      <Dessins dessins={m.fixes} />
      <Dessins dessins={m.lots[0].dessins} />
      <Dessins dessins={m.lots[1].dessins} />
    </>
  )
}
