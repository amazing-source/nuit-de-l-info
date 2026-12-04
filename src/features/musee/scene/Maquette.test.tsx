import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxNavigateur } from '../../../test/navigateur'

// Un modèle exporté de Blender : un cube de deux mètres, posé cinq mètres à droite de l'origine, en métal poli.
async function charger() {
  fauxNavigateur()
  fauxDocument()
  const modele = new Group()
  const matiere = new MeshStandardMaterial({ metalness: 1, roughness: 0.1 })
  const cube = new Mesh(new BoxGeometry(2, 2, 2), matiere)
  cube.position.set(5, 0, 0)
  modele.add(cube)
  const charges = fauxDrei(() => modele)
  const { default: Maquette } = await import('./Maquette')
  return { Maquette, modele, matiere, charges }
}

// Une maquette sur un large socle, comme les dioramas de Blender : une dalle de 3 m de côté, et un mât de 2 m posé dessus.
async function chargerSocle() {
  fauxNavigateur()
  fauxDocument()
  const modele = new Group()
  const dalle = new Mesh(new BoxGeometry(3, 0.2, 3), new MeshStandardMaterial())
  const mat = new Mesh(new BoxGeometry(0.3, 2, 0.3), new MeshStandardMaterial())
  mat.position.y = 1.1
  modele.add(dalle, mat)
  fauxDrei(() => modele)
  const { default: Maquette } = await import('./Maquette')
  return { Maquette }
}

// Les sommets de la scène, là où ils sont dessinés.
function sommetsDessines(scene: Object3D) {
  scene.updateMatrixWorld(true)
  const points: Vector3[] = []
  scene.traverse((objet) => {
    const positions = (objet as Mesh).geometry?.getAttribute('position')
    if (!positions) return
    for (let i = 0; i < positions.count; i++) points.push(new Vector3().fromBufferAttribute(positions, i).applyMatrix4(objet.matrixWorld))
  })
  return points
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('une maquette dans sa sphère', () => {
  it('centre le modèle et le ramène à la taille de la sphère, sans la toucher', async () => {
    const { Maquette, modele, charges } = await charger()
    const { demonter } = await monter(<Maquette url="/models/essai.glb" rotation={[0.1, 0.2, 0]} />)
    expect(charges).toEqual(['/models/essai.glb'])
    // Le centre du cube revient à l'origine.
    expect(modele.position.toArray()).toEqual([-5, -0, -0])
    // Son coin le plus éloigné est à √3 m du centre : il doit finir à 1,22 m.
    const echelle = modele.parent!
    expect(echelle.scale.x).toBeCloseTo(1.22 / Math.sqrt(3), 6)
    expect(echelle.rotation.x).toBeCloseTo(0.1, 6)
    expect(echelle.rotation.y).toBeCloseTo(0.2, 6)
    await demonter()
  })

  it('rend le métal poli plus mat, pour qu’il reste lisible dans la réserve sombre', async () => {
    const { Maquette, matiere } = await charger()
    const { demonter } = await monter(<Maquette url="/models/essai.glb" />)
    expect(matiere.metalness).toBe(0.55)
    expect(matiere.roughness).toBe(0.35)
    expect(matiere.envMapIntensity).toBe(2.2)
    await demonter()
  })

  it('penche vers le visiteur et pivote sur elle-même tant que la pièce est vivante', async () => {
    const { Maquette, modele } = await charger()
    const live = { current: true }
    const { scene, demonter, images } = await monter(<Maquette url="/models/essai.glb" incline={0.5} tourne={0.2} live={live} />)
    expect(scene.children[0].rotation.x).toBeCloseTo(0.5, 6)
    const pivot = modele.parent!.parent!
    await images(60)
    expect(pivot.rotation.y).toBeCloseTo(0.2, 2)
    live.current = false
    await images(60)
    expect(pivot.rotation.y).toBeCloseTo(0.2, 2)
    await demonter()
  })

  it('se troue comme un souvenir qui s’efface, mais reste entière tant qu’il est assez net', async () => {
    const { Maquette, matiere } = await charger()
    const body = new MeshStandardMaterial({ alphaHash: true, opacity: 0.9 })
    const { demonter, images } = await monter(<Maquette url="/models/essai.glb" body={body} />)
    await images(1)
    expect(matiere.alphaHash).toBe(true)
    expect(matiere.opacity).toBe(1)
    body.opacity = 0.31
    await images(1)
    expect(matiere.opacity).toBeCloseTo(0.5, 6)
    await demonter()
  })

  it('penchée vers le visiteur, reste au centre de la sphère : le bord avant du socle ne la fait pas descendre', async () => {
    const { Maquette } = await chargerSocle()
    const { scene, demonter } = await monter(<Maquette url="/models/diorama.glb" incline={0.34} />)
    const vu = new Box3().setFromPoints(sommetsDessines(scene)).getCenter(new Vector3())
    expect(vu.x).toBeCloseTo(0, 6)
    expect(vu.y).toBeCloseTo(0, 6)
    expect(vu.z).toBeCloseTo(0, 6)
    await demonter()
  })

  it('ne touche jamais le verre, sous aucun des angles où elle pivote', async () => {
    const { Maquette } = await chargerSocle()
    const live = { current: true }
    const { scene, images, demonter } = await monter(<Maquette url="/models/diorama.glb" incline={0.34} tourne={0.5} live={live} />)
    let auPlusLoin = 0
    for (let tour = 0; tour < 14; tour++) {
      await images(30)
      for (const point of sommetsDessines(scene)) auPlusLoin = Math.max(auPlusLoin, point.length())
    }
    expect(auPlusLoin).toBeLessThanOrEqual(1.22 + 1e-9)
    // Et elle remplit bien la sphère : son point le plus éloigné touche presque le rayon permis.
    expect(auPlusLoin).toBeGreaterThan(1.1)
    await demonter()
  })

  it('reste opaque quand c’est une archive', async () => {
    const { Maquette, matiere } = await charger()
    const body = new MeshStandardMaterial({ alphaHash: false, opacity: 0.2 })
    const { demonter, images } = await monter(<Maquette url="/models/essai.glb" body={body} />)
    await images(2)
    expect(matiere.alphaHash).toBe(false)
    expect(matiere.opacity).toBe(1)
    await demonter()
  })
})
