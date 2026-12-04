import { afterEach, describe, expect, it, vi } from 'vitest'
import { Group, Mesh, Vector3, type InstancedMesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type SphereGeometry } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxMobilier, objet } from '../../../test/modeles'
import { fauxNavigateur } from '../../../test/navigateur'

// La réserve entière : l'embarcation et la caméra, la voie, les portiques, les pièces, le ciel et le décor.
// Les fichiers .glb sont remplacés par de faux objets nommés comme dans Blender ; `sansModeles` simule
// des fichiers absents : le mobilier (voie.glb, mobilier.glb), ou les maquettes des pièces.
async function charger({ sansMobilier = false, sansMaquettes = false } = {}) {
  fauxNavigateur({ search: '?tier=medium' })
  // La réserve écoute la fenêtre pour se redessiner : la fausse fenêtre doit savoir s'abonner.
  Object.assign(globalThis.window, { addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 720 })
  fauxDocument()
  const decor = ['prop_rayonnage', 'prop_serveur', 'prop_paillasse', 'prop_feuillets'].map((nom) => objet(nom, ['Bois']))
  const fichier = fauxMobilier()
  decor.forEach((o) => fichier.add(o))
  const charges = fauxDrei((url) => {
    if (sansMobilier && /voie|mobilier/.test(url)) throw new Error(`Could not load ${url}`)
    if (sansMaquettes && !/voie|mobilier|decor/.test(url)) throw new Error(`Could not load ${url}`)
    return fichier
  })
  const [{ default: Reserve }, trajet, { useVisit }, { useQuality }, voie, stops, { SCULPT_Y }] = await Promise.all([
    import('./Reserve'),
    import('../trajet'),
    import('../state'),
    import('../../../lib/quality'),
    import('../voie'),
    import('../data/stops'),
    import('./commun'),
  ])
  return { Reserve, useVisit, useQuality, charges, SCULPT_Y, ...trajet, ...voie, ...stops }
}

const tous = (racine: Object3D) => {
  const liste: Object3D[] = []
  racine.traverse((o) => liste.push(o))
  return liste
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
  vi.restoreAllMocks()
})

describe('la réserve', () => {
  it('monte toute la scène : la voie, les portiques, une pièce par station et l’embarcation modelée', async () => {
    const { Reserve, STOPS, trajet, gallery, DISTANCES } = await charger()
    trajet.d = DISTANCES[0]
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Reserve />)
    await images(2)
    const objets = tous(scene)
    // L'embarcation modelée (wagon.glb) a remplacé la coque faite de boîtes.
    expect(objets.some((o) => o.name === 'wagon')).toBe(true)
    // Les rails modelés sont dessinés par instances, un mètre à la fois, d'un bout à l'autre de la voie.
    const rails = objets.find((o) => (o as InstancedMesh).isInstancedMesh && ((o as InstancedMesh).material as MeshStandardMaterial).name === 'Rail') as InstancedMesh
    expect(rails.count).toBeGreaterThan(200)
    // Une sphère de verre par pièce du musée.
    const pieces = STOPS.filter((stop) => stop.kind === 'piece').length
    const spheres = objets.filter((o) => (o as Mesh).isMesh && (o as Mesh).geometry?.type === 'SphereGeometry' && ((o as Mesh).geometry as SphereGeometry).parameters.radius === 0.8)
    expect(spheres.length).toBe(pieces)
    await demonter()
  })

  it('garde ses formes simples quand les fichiers du mobilier manquent', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { Reserve, trajet, gallery, DISTANCES } = await charger({ sansMobilier: true })
    trajet.d = DISTANCES[0]
    gallery.focus = 0
    const { scene, demonter, images } = await monter(<Reserve />)
    await images(2)
    const objets = tous(scene)
    // Pas de rails modelés dessinés mètre par mètre (leur matière s'appelle « Rail » dans le faux fichier)…
    expect(objets.some((o) => (o as InstancedMesh).isInstancedMesh && ((o as InstancedMesh).material as MeshStandardMaterial).name === 'Rail')).toBe(false)
    // … mais les rails en tubes, comme avant les modèles.
    expect(objets.some((o) => (o as Mesh).isMesh && (o as Mesh).geometry?.type === 'TubeGeometry')).toBe(true)
    await demonter()
  })
})

describe('une maquette qui manque', () => {
  it('laisse sa sphère vide, sans arrêter la scène', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { Reserve, trajet, gallery, DISTANCES, STOPS } = await charger({ sansMaquettes: true })
    const station = STOPS.findIndex((stop) => stop.kind === 'piece')
    trajet.d = DISTANCES[station]
    gallery.focus = station
    const { scene, demonter, images } = await monter(<Reserve />)
    await images(5)
    const objets = tous(scene)
    // La scène est toujours là, avec son embarcation, ses portiques et ses sphères de verre.
    expect(objets.some((o) => o.name === 'wagon')).toBe(true)
    expect(objets.filter((o) => (o as Mesh).isMesh && (o as Mesh).geometry?.type === 'SphereGeometry').length).toBeGreaterThan(10)
    await demonter()
  })
})

describe('la caméra, à bord', () => {
  it('suit l’embarcation sur la voie, à hauteur d’yeux', async () => {
    const { Reserve, trajet, gallery, DISTANCES, poseA } = await charger()
    trajet.d = DISTANCES[3]
    gallery.focus = 3
    const { etat, demonter, images } = await monter(<Reserve />)
    await images(30)
    const camera = etat().camera as PerspectiveCamera
    const position = new Vector3()
    poseA(trajet.d, position, new Vector3())
    expect(camera.position.x).toBeCloseTo(position.x, 1)
    expect(camera.position.z).toBeCloseTo(position.z, 1)
    expect(camera.position.y - position.y).toBeCloseTo(1.15, 1)
    await demonter()
  })

  it('ouvre le champ de vision à pleine vitesse, et le referme à l’arrêt', async () => {
    const { Reserve, trajet, gallery, DISTANCES } = await charger()
    trajet.d = DISTANCES[2] + 4
    gallery.focus = 2.3
    trajet.v = 0
    const { etat, demonter, images } = await monter(<Reserve />)
    await images(60)
    const camera = etat().camera as PerspectiveCamera
    const repos = camera.fov
    expect(repos).toBeCloseTo(62, 0)
    trajet.v = 30
    await images(120)
    expect(camera.fov).toBeGreaterThan(repos + 5)
    trajet.v = 0
    await images(240)
    expect(camera.fov).toBeCloseTo(repos, 0)
    await demonter()
  })

  it('devant la porte du présent, tourne la tête pour la ranger à droite du texte, et revient dans l’axe pour la franchir', async () => {
    const { Reserve, trajet, gallery, DISTANCES, STOPS, poseA } = await charger()
    const derniere = STOPS.length - 1
    trajet.d = DISTANCES[derniere]
    trajet.v = 0
    gallery.focus = derniere
    const { etat, demonter, images } = await monter(<Reserve />)
    await images(180)
    const camera = etat().camera as PerspectiveCamera
    const voie = new Vector3()
    poseA(trajet.d, new Vector3(), voie)
    // De combien la caméra regarde à gauche de la voie (en radians, vu du dessus).
    const aGauche = () => {
      const vue = camera.getWorldDirection(new Vector3())
      return Math.atan2(vue.x * voie.z - vue.z * voie.x, vue.x * voie.x + vue.z * voie.z)
    }
    expect(aGauche()).toBeCloseTo(0.3, 1)
    // La traversée commence : la tête revient vers la porte.
    trajet.franchit = true
    await images(180)
    expect(Math.abs(aGauche())).toBeLessThan(0.05)
    trajet.franchit = false
    await demonter()
  })

  it('montre où est la pièce à l’écran quand on est arrêté devant elle', async () => {
    const { Reserve, trajet, gallery, viseur, DISTANCES, STOPS } = await charger()
    const station = STOPS.findIndex((stop) => stop.kind === 'piece')
    trajet.d = DISTANCES[station]
    trajet.v = 0
    gallery.focus = station
    const { demonter, images } = await monter(<Reserve />)
    await images(90)
    expect(viseur.visible).toBe(true)
    expect(viseur.x).toBeGreaterThan(0.5)
    expect(viseur.x).toBeLessThan(1)
    expect(viseur.y).toBeGreaterThan(0)
    expect(viseur.y).toBeLessThan(1)
    expect(viseur.rayon).toBeGreaterThan(0.05)
    await demonter()
  })

  it('quitte l’embarcation pour tourner autour de la pièce qu’on examine, puis revient à bord', async () => {
    const { Reserve, useVisit, trajet, gallery, viseur, DISTANCES, STOPS, placeDe, SCULPT_Y } = await charger()
    const station = STOPS.findIndex((stop) => stop.kind === 'piece')
    trajet.d = DISTANCES[station]
    trajet.v = 0
    gallery.focus = station
    useVisit.setState({ active: station, enRoute: false, examen: false })
    const { etat, demonter, images } = await monter(<Reserve />)
    await images(60)
    const camera = etat().camera as PerspectiveCamera
    const aBord = camera.position.clone()
    const centre = placeDe(station).position.add(new Vector3(0, SCULPT_Y, 0))

    useVisit.setState({ examen: true })
    await images(240)
    // Devant la sphère, à un peu plus de trois mètres, le champ resserré comme à la loupe.
    expect(camera.position.distanceTo(centre)).toBeGreaterThan(2.8)
    expect(camera.position.distanceTo(centre)).toBeLessThan(3.8)
    expect(camera.fov).toBeLessThan(50)
    expect(viseur.visible).toBe(false)
    // Elle tourne autour : un peu plus tard, elle n'est plus au même endroit.
    const avant = camera.position.clone()
    await images(120)
    expect(camera.position.distanceTo(avant)).toBeGreaterThan(0.2)

    useVisit.setState({ examen: false })
    await images(300)
    expect(camera.position.distanceTo(aBord)).toBeLessThan(0.2)
    await demonter()
  })
})

describe('le décor et le ciel de la réserve', () => {
  it('charge le kit de décor de l’époque où l’on est', async () => {
    const { Reserve, trajet, gallery, DISTANCES, charges } = await charger()
    trajet.d = DISTANCES[0]
    gallery.focus = 0
    const { demonter, images } = await monter(<Reserve />)
    await images(3)
    expect(charges.some((url) => url.includes('decor-passe'))).toBe(true)
    expect(charges.some((url) => url.includes('voie.glb'))).toBe(true)
    expect(charges.some((url) => url.includes('mobilier.glb'))).toBe(true)
    await demonter()
  })

  it('ne casse pas quand on la démonte, même au milieu d’un trajet', async () => {
    const { Reserve, trajet, gallery, DISTANCES } = await charger()
    trajet.d = DISTANCES[5] + 7
    trajet.v = 20
    gallery.focus = 5.4
    const { scene, demonter, images } = await monter(<Reserve />)
    await images(10)
    expect(scene.children.length).toBeGreaterThan(5)
    await expect(demonter()).resolves.not.toThrow()
    expect(new Group()).toBeTruthy()
  })
})
