import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Vector3, type InstancedMesh } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

// Un faux fichier de kit : un cube par modèle attendu, nommé comme dans Blender.
function fauxKit(noms: string[]) {
  const scene = new Group()
  for (const nom of noms) {
    const modele = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#888888' }))
    modele.name = nom
    scene.add(modele)
  }
  return scene
}

async function charger(machine: Machine = {}, { absent = '' } = {}) {
  fauxNavigateur(machine)
  fauxDocument()
  const { EPOQUES } = await import('../epoques')
  const tousLesModeles = EPOQUES.flatMap((epoque) => epoque.decor.modeles.map((modele) => modele.nom))
  const charges = fauxDrei((fichier) => {
    if (fichier === absent) throw new Error(`Could not load ${fichier}`)
    return fauxKit(tousLesModeles)
  })
  const [{ default: Decors }, { planDuDecor }, { gallery }, { useQuality }, stops] = await Promise.all([
    import('./Decor'),
    import('../decor'),
    import('../trajet'),
    import('../../../lib/quality'),
    import('../data/stops'),
  ])
  return { Decors, EPOQUES, planDuDecor, gallery, useQuality, charges, ...stops }
}

const instances = (scene: { children: object[] }) => scene.children.filter((objet) => (objet as InstancedMesh).isInstancedMesh) as InstancedMesh[]
// Les modèles du décor ont une matière éclairée ; les flaques de lumière et les lueurs, non.
const modeles = (scene: { children: object[] }) => instances(scene).filter((objet) => (objet.material as MeshStandardMaterial).isMeshStandardMaterial)
const flaques = (scene: { children: object[] }) => instances(scene).filter((objet) => !(objet.material as MeshStandardMaterial).isMeshStandardMaterial)
const lueurs = (scene: { children: object[] }) => scene.children.filter((objet) => (objet as Mesh).isMesh && !(objet as InstancedMesh).isInstancedMesh)
const copies = (scene: { children: object[] }) => modeles(scene).reduce((somme, objet) => somme + objet.count, 0)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
  vi.restoreAllMocks()
})

describe('le décor dans la scène', () => {
  it('ne charge à l’entrée que le décor de la première époque, et pose tout ce que prévoit le plan', async () => {
    const { Decors, EPOQUES, planDuDecor, gallery, charges } = await charger()
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    const archives = EPOQUES[0]
    const plan = planDuDecor(archives)
    expect([...new Set(charges)].sort()).toEqual([...new Set(archives.decor.modeles.map((modele) => modele.fichier ?? archives.decor.fichier))].sort())
    expect(copies(scene)).toBe(plan.length)
    // Une flaque de lumière sous chaque modèle posé au sol, pas sous ce qui flotte.
    expect(flaques(scene).reduce((somme, objet) => somme + objet.count, 0)).toBe(plan.filter((pose) => !pose.vol).length)
    expect(lueurs(scene)).toHaveLength(10)
    await demonter()
  })

  it('charge le décor de l’époque où l’on arrive et retire celui qu’on a quitté', async () => {
    const { Decors, EPOQUES, planDuDecor, gallery, charges, stationDe } = await charger()
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    const duPasse = modeles(scene)
    const liberes = vi.fn()
    duPasse.forEach((objet) => objet.addEventListener('dispose', liberes))

    gallery.focus = stationDe(2046)
    await images(2)
    const futur = EPOQUES[3]
    expect(charges).toContain(futur.decor.fichier)
    expect(copies(scene)).toBe(planDuDecor(futur).length)
    // Les instances du passé sont rendues à la carte graphique : la mémoire ne grossit pas au fil du trajet.
    expect(liberes).toHaveBeenCalledTimes(duPasse.length)
    await demonter()
  })

  it('affiche deux époques à la fois près de leur frontière', async () => {
    const { Decors, EPOQUES, planDuDecor, gallery, stationDe } = await charger()
    gallery.focus = stationDe(2015)
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    expect(copies(scene)).toBe(planDuDecor(EPOQUES[0]).length + planDuDecor(EPOQUES[1]).length)
    expect(lueurs(scene)).toHaveLength(20)
    await demonter()
  })

  it('pose moitié moins de décor en mode sobre', async () => {
    const { Decors, EPOQUES, planDuDecor, gallery } = await charger({ search: '?tier=low' })
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    expect(copies(scene)).toBe(planDuDecor(EPOQUES[0], 0.5).length)
    expect(copies(scene)).toBeLessThan(planDuDecor(EPOQUES[0]).length)
    expect(lueurs(scene)).toHaveLength(5)
    await demonter()
  })

  it('garde le reste du décor quand un fichier manque', async () => {
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { EPOQUES } = await charger()
    const archives = EPOQUES[0]
    const fichiers = [...new Set(archives.decor.modeles.map((modele) => modele.fichier ?? archives.decor.fichier))]
    // Le fichier du kit principal manque ; s'il y en a un second (ce qui flotte dans le ciel), il doit rester.
    const { Decors, planDuDecor, gallery } = await charger({}, { absent: archives.decor.fichier })
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    const ailleurs = planDuDecor(archives).filter((pose) => archives.decor.modeles.find((modele) => modele.nom === pose.modele)?.fichier)
    expect(copies(scene)).toBe(fichiers.length > 1 ? ailleurs.length : 0)
    // Les lueurs du ciel ne dépendent d'aucun fichier : elles sont toujours là.
    expect(lueurs(scene)).toHaveLength(10)
    expect(avertir).toHaveBeenCalled()
    await demonter()
  })

  it('fait flotter ce qui vole, image après image, et le fige pendant une pause', async () => {
    const { Decors, gallery, useQuality, stationDe } = await charger()
    gallery.focus = stationDe(2046)
    const { scene, demonter, images } = await monter(<Decors />)
    await images(1)
    const enVol = modeles(scene).find((objet) => !objet.frustumCulled)!
    expect(enVol.count).toBeGreaterThan(10)
    const hauteur = () => {
      const matrice = new Matrix4()
      enVol.getMatrixAt(0, matrice)
      return new Vector3().setFromMatrixPosition(matrice).y
    }
    const depart = hauteur()
    await images(120)
    const plusTard = hauteur()
    expect(plusTard).not.toBeCloseTo(depart, 3)
    useQuality.getState().togglePaused()
    await images(120)
    expect(hauteur()).toBe(plusTard)
    await demonter()
  })
})
