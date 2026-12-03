import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AdditiveBlending, CircleGeometry, Color, MeshBasicMaterial, Vector3, type InstancedMesh } from 'three'
import ErrorBoundary from '../../../components/ErrorBoundary'
import { useQuality } from '../../../lib/quality'
import { anneeA } from '../data/stops'
import { planDuDecor, tronconDe } from '../decor'
import { EPOQUES, type Epoque } from '../epoques'
import { gallery } from '../trajet'
import { droiteA, poseA } from '../voie'
import { prng, textures } from './commun'
import { fichierDe, fichiersDe, lotsDe, placer, placerFlaques } from './lots'

// Le décor de chaque époque : un kit de modèles fait dans Blender (un fichier .glb par kit),
// dont les modèles sont posés de part et d'autre de la voie selon le plan de decor.ts.
// Seules les époques proches du visiteur sont chargées et affichées.

// Combien d'années avant et après une époque son décor reste affiché.
const MARGE = 4.5

export default function Decors() {
  const [proches, setProches] = useState('')
  const vues = useRef('')
  useFrame(() => {
    const annee = anneeA(gallery.focus)
    const cles = EPOQUES.filter((epoque) => annee >= epoque.debut - MARGE && annee <= epoque.fin + MARGE)
      .map((epoque) => epoque.cle)
      .join(' ')
    if (cles !== vues.current) {
      vues.current = cles
      setProches(cles)
    }
  })
  return (
    <>
      {EPOQUES.filter((epoque) => proches.split(' ').includes(epoque.cle)).flatMap((epoque) =>
        fichiersDe(epoque).map((fichier) => (
          // Un fichier absent ou illisible ne doit rien casser : l'époque reste simplement sans ce décor-là.
          <ErrorBoundary key={epoque.cle + fichier} fallback={null}>
            <Suspense fallback={null}>
              <Kit epoque={epoque} fichier={fichier} />
            </Suspense>
          </ErrorBoundary>
        )),
      )}
      {/* Les lueurs couvrent beaucoup d'écran : on ne dessine que celles des époques proches. */}
      {EPOQUES.filter((epoque) => proches.split(' ').includes(epoque.cle)).map((epoque) => (
        <Lueurs key={epoque.cle} epoque={epoque} />
      ))}
    </>
  )
}

const HALO = new CircleGeometry(1, 32)

// Les modèles qu'une époque prend dans un fichier, posés selon le plan.
function Kit({ epoque, fichier }: { epoque: Epoque; fichier: string }) {
  const tier = useQuality((s) => s.tier)
  const { scene } = useGLTF(fichier)
  const halos = useRef<InstancedMesh>(null)

  const { lots, auSol } = useMemo(() => {
    const ici = new Set(epoque.decor.modeles.filter((modele) => fichierDe(epoque, modele) === fichier).map((modele) => modele.nom))
    const poses = planDuDecor(epoque, tier === 'low' ? 0.5 : 1).filter((pose) => ici.has(pose.modele))
    return { lots: lotsDe(scene, poses), auSol: poses.filter((pose) => !pose.vol) }
  }, [scene, epoque, fichier, tier])
  // Les formes et les matières appartiennent au fichier du kit, gardé en mémoire : on ne libère que les instances.
  useEffect(() => () => lots.forEach(({ dessin }) => dessin.dispose()), [lots])

  // Une flaque de lumière sous chaque modèle posé, à la couleur de l'époque : il ne flotte pas dans le noir.
  useLayoutEffect(() => {
    if (halos.current) placerFlaques(halos.current, auSol)
  }, [auSol])
  const flaque = useMemo(
    () => new MeshBasicMaterial({ map: textures().radial, color: epoque.accent, transparent: true, opacity: 0.38, blending: AdditiveBlending, depthWrite: false }),
    [epoque],
  )
  useEffect(() => () => flaque.dispose(), [flaque])

  useFrame((state) => {
    if (useQuality.getState().paused) return
    for (const lot of lots) if (lot.vol) placer(lot, state.clock.elapsedTime)
  })

  return (
    <>
      {lots.map(({ dessin }) => (
        <primitive key={dessin.uuid} object={dessin} />
      ))}
      {auSol.length > 0 && <instancedMesh ref={halos} args={[HALO, flaque, auSol.length]} frustumCulled={false} />}
    </>
  )
}

// De grandes lueurs dans le ciel de chaque époque, à ses deux couleurs : une aurore lointaine, sans brouillard.
function Lueurs({ epoque }: { epoque: Epoque }) {
  const tier = useQuality((s) => s.tier)
  const { lueurs, matieres } = useMemo(() => {
    const random = prng(epoque.fin * 13)
    const [debut, fin] = tronconDe(epoque)
    const position = new Vector3()
    const direction = new Vector3()
    const droite = new Vector3()
    const matieres = [epoque.accent, epoque.second].map(
      (couleur) =>
        new MeshBasicMaterial({ map: textures().radial, color: new Color(couleur), transparent: true, opacity: 0.085, blending: AdditiveBlending, depthWrite: false, fog: false }),
    )
    const total = tier === 'low' ? 5 : 10
    const lueurs = Array.from({ length: total }, (_, i) => {
      const d = debut + ((i + random()) / total) * (fin - debut)
      poseA(d, position, direction)
      droiteA(d, droite)
      const cote = i % 2 === 0 ? -1 : 1
      const place = position.clone().addScaledVector(droite, cote * (30 + random() * 26))
      place.y = position.y + 4 + random() * 24
      // Chaque lueur fait face à la voie.
      return { place, cap: Math.atan2(position.x - place.x, position.z - place.z), taille: 34 + random() * 30, matiere: matieres[i % 2] }
    })
    return { lueurs, matieres }
  }, [epoque, tier])
  useEffect(() => () => matieres.forEach((matiere) => matiere.dispose()), [matieres])
  return (
    <>
      {lueurs.map(({ place, cap, taille, matiere }, i) => (
        <mesh key={i} position={place} rotation-y={cap} scale={taille} material={matiere} renderOrder={-1}>
          <planeGeometry />
        </mesh>
      ))}
    </>
  )
}
