import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type CylinderGeometry,
  type MeshBasicMaterial,
  type Object3D,
  type Points,
  type ShaderMaterial,
} from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

// Une maquette : un cube décentré, comme un modèle exporté de Blender. Un même fichier donne toujours la même scène.
function fauxModeles(enAttente: string) {
  const cache = new Map<string, Object3D>()
  return (fichier: string) => {
    // Un téléchargement qui ne finit jamais : React montre ce qu'il faut pendant l'attente.
    if (fichier === enAttente) throw new Promise(() => {})
    if (!cache.has(fichier)) {
      const scene = new Group()
      const cube = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#999999' }))
      cube.position.set(2, 1, 0)
      scene.add(cube)
      cache.set(fichier, scene)
    }
    return cache.get(fichier)!
  }
}

async function charger(machine: Machine = {}, { enAttente = '' } = {}) {
  fauxNavigateur(machine)
  const dessin = fauxDocument()
  const charges = fauxDrei(fauxModeles(enAttente))
  const [{ default: Exhibit }, { gallery }, { useVisit }, { useQuality }, voie, stops] = await Promise.all([
    import('./Exhibit'),
    import('../trajet'),
    import('../state'),
    import('../../../lib/quality'),
    import('../voie'),
    import('../data/stops'),
  ])
  // Une station et sa pièce, choisies par ce qu'on veut y trouver.
  const station = (garder: (stop: (typeof stops.STOPS)[number]) => boolean) => {
    const index = stops.STOPS.findIndex(garder)
    const stop = stops.STOPS[index]
    if (stop.kind !== 'piece') throw new Error('pièce attendue')
    const { position, rotationY } = voie.placeDe(index)
    return { index, stop, position, rotationY }
  }
  return { Exhibit, gallery, useVisit, useQuality, station, dessin, charges, ...stops }
}

// Les parties d'une vitrine, reconnues à leur forme.
function vitrine(scene: { children: Object3D[] }) {
  const groupe = scene.children[0] as Group
  const formes = groupe.children.filter((objet) => (objet as Mesh).isMesh) as Mesh[]
  const cylindre = (ouvert: boolean) =>
    formes.find((forme) => forme.geometry.type === 'CylinderGeometry' && (forme.geometry as CylinderGeometry).parameters.openEnded === ouvert)
  return {
    groupe,
    socle: cylindre(false),
    faisceau: cylindre(true),
    halo: formes.find((forme) => forme.geometry.type === 'CircleGeometry')!,
    plaque: formes.find((forme) => forme.geometry.type === 'PlaneGeometry')!,
    verre: formes.find((forme) => (forme.material as ShaderMaterial).isShaderMaterial)! as Mesh & { material: ShaderMaterial },
    flotte: groupe.children.find((objet) => objet.type === 'Group') as Group,
    poussiere: groupe.children.find((objet) => (objet as Points).isPoints) as (Points & { material: ShaderMaterial }) | undefined,
  }
}

const estSouvenir = (stop: { kind: string; piece?: { kind: string } }) => stop.kind === 'piece' && stop.piece?.kind === 'souvenir'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('une vitrine de la réserve', () => {
  it('dresse un socle, un anneau, un halo, la plaque de l’année, un faisceau et la sphère de verre', async () => {
    const { Exhibit, station, dessin } = await charger({ search: '?tier=medium' })
    const { index, stop, position, rotationY } = station((s) => s.kind === 'piece' && s.piece.sculpture === 'trouNoir')
    const { scene, demonter } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    const v = vitrine(scene)
    expect(v.groupe.position.toArray()).toEqual(position.toArray())
    expect(v.groupe.rotation.y).toBeCloseTo(rotationY, 6)
    expect(v.socle).toBeDefined()
    expect(v.faisceau).toBeDefined()
    expect(dessin.textes).toContain(String(stop.piece.year))
    expect((v.plaque.material as MeshBasicMaterial).map).not.toBeNull()
    // Une archive est bien réelle : elle ne part pas en poussière.
    expect(v.poussiere).toBeUndefined()
    await demonter()
  })

  it('se passe du cylindre quand le socle modelé l’a remplacé, et de faisceau et de poussière en mode sobre', async () => {
    const { Exhibit, station } = await charger({ search: '?tier=low' })
    const { index, stop, position, rotationY } = station(estSouvenir)
    const { scene, demonter } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} socle={false} />)
    const v = vitrine(scene)
    expect(v.socle).toBeUndefined()
    expect(v.faisceau).toBeUndefined()
    expect(v.poussiere).toBeUndefined()
    await demonter()
  })

  it('laisse échapper la poussière d’un souvenir : 240 grains en qualité moyenne, 520 en qualité haute', async () => {
    for (const [tier, grains] of [
      ['medium', 240],
      ['high', 520],
    ] as const) {
      const { Exhibit, station } = await charger({ search: `?tier=${tier}` })
      const { index, stop, position, rotationY } = station(estSouvenir)
      const { scene, demonter } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
      expect(vitrine(scene).poussiere!.geometry.getAttribute('position').count).toBe(grains)
      await demonter()
    }
  })

  it('ne monte une maquette qu’à l’approche du visiteur, et la retire quand il s’éloigne', async () => {
    const { Exhibit, station, gallery, charges } = await charger()
    const { index, stop, position, rotationY } = station(estSouvenir)
    gallery.focus = index + 3
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(2)
    const { flotte } = vitrine(scene)
    expect(flotte.children).toHaveLength(0)
    expect(charges).toHaveLength(0)
    gallery.focus = index + 2
    await images(2)
    expect(flotte.children).toHaveLength(1)
    expect(charges[0]).toMatch(/^\/models\/.+\.glb$/)
    gallery.focus = index + 3.5
    await images(2)
    expect(flotte.children).toHaveLength(0)
    await demonter()
  })

  it('montre un polyèdre qui tourne tant que la maquette se télécharge', async () => {
    const { Exhibit, station, gallery } = await charger({}, { enAttente: '/models/abysses.glb' })
    const { index, stop, position, rotationY } = station((s) => s.kind === 'piece' && s.piece.sculpture === 'relief')
    gallery.focus = index
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(2)
    const attente = vitrine(scene).flotte.children[0] as Mesh
    expect(attente.geometry.type).toBe('IcosahedronGeometry')
    expect((attente.material as MeshBasicMaterial).wireframe).toBe(true)
    const avant = attente.rotation.y
    await images(30)
    expect(attente.rotation.y).toBeGreaterThan(avant)
    await demonter()
  })

  it('passe le verre à l’orange quand on ancre le souvenir, avec un éclat qui retombe', async () => {
    const { Exhibit, station, gallery, useVisit } = await charger({ search: '?tier=medium' })
    const { index, stop, position, rotationY } = station(estSouvenir)
    gallery.focus = index
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(30)
    const v = vitrine(scene)
    const couleur = v.verre.material.uniforms.uColor.value
    // Un souvenir intact : un verre ivoire.
    expect(couleur.b).toBeGreaterThan(0.6)
    useVisit.getState().ancrer(stop.piece.id)
    await images(2)
    const halo = v.halo.material as MeshBasicMaterial
    expect(halo.opacity).toBeGreaterThan(0.55)
    await images(240)
    expect(couleur.r).toBeGreaterThan(0.8)
    expect(couleur.r).toBeGreaterThan(couleur.b * 3)
    expect(halo.opacity).toBeCloseTo(0.3, 2)
    // Ancré, il ne perd plus rien.
    expect(v.poussiere!.material.uniforms.uLoss.value).toBeLessThan(0.01)
    await demonter()
  })

  it('efface un souvenir oublié : la maquette se troue, le verre ternit, la poussière s’échappe puis se dissipe', async () => {
    const { Exhibit, station, gallery, useVisit, PRESENT } = await charger({ search: '?tier=medium' })
    const { index, stop, position, rotationY } = station(estSouvenir)
    gallery.focus = index
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(30)
    const v = vitrine(scene)
    let matiere: MeshStandardMaterial | undefined
    v.flotte.traverse((objet) => {
      if ((objet as Mesh).isMesh) matiere = (objet as Mesh).material as MeshStandardMaterial
    })
    expect(matiere!.alphaHash).toBe(true)
    expect(matiere!.opacity).toBe(1)
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(100000)
    expect(useVisit.getState().etat[stop.piece.id]).toBe('efface')
    await images(240)
    expect(matiere!.opacity).toBeLessThan(0.05)
    expect(v.verre.material.uniforms.uForce.value).toBeCloseTo(0.2, 2)
    expect(v.poussiere!.material.uniforms.uLoss.value).toBeGreaterThan(0.95)
    expect(v.poussiere!.material.uniforms.uGone.value).toBeLessThan(0.3)
    await demonter()
  })

  it('regarde la pièce à la loupe quand on l’examine : la vitrine s’efface et la pièce grossit', async () => {
    const { Exhibit, station, gallery, useVisit } = await charger({ search: '?tier=medium' })
    const { index, stop, position, rotationY } = station((s) => s.kind === 'piece' && s.piece.sculpture === 'trouNoir')
    gallery.focus = index
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(240)
    const v = vitrine(scene)
    expect(v.verre.material.uniforms.uForce.value).toBeCloseTo(0.75, 2)
    expect(v.flotte.scale.x).toBeCloseTo(0.62, 3)
    useVisit.setState({ active: index, examen: true })
    await images(240)
    expect(v.verre.material.uniforms.uForce.value).toBeCloseTo(0.15, 2)
    expect(v.flotte.scale.x).toBeCloseTo(0.62 * 1.08, 3)
    expect((v.faisceau!.material as MeshBasicMaterial).opacity).toBeCloseTo(0.14, 2)
    // L'examen d'une autre pièce ne change rien ici.
    useVisit.setState({ active: index + 1 })
    await images(240)
    expect(v.flotte.scale.x).toBeCloseTo(0.62, 3)
    await demonter()
  })

  it('fait flotter et tourner la pièce proche, et la fige pendant une pause', async () => {
    const { Exhibit, station, gallery, useQuality } = await charger()
    const { index, stop, position, rotationY } = station((s) => s.kind === 'piece' && s.piece.sculpture === 'helice')
    gallery.focus = index
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(2)
    const { flotte } = vitrine(scene)
    const [hauteur, cap] = [flotte.position.y, flotte.rotation.y]
    await images(60)
    expect(flotte.position.y).not.toBeCloseTo(hauteur, 4)
    expect(flotte.rotation.y).toBeGreaterThan(cap)
    useQuality.getState().togglePaused()
    await images(1)
    const [figee, arretee] = [flotte.position.y, flotte.rotation.y]
    await images(60)
    expect(flotte.position.y).toBe(figee)
    expect(flotte.rotation.y).toBe(arretee)
    await demonter()
  })

  it('ne fait rien bouger quand la pièce est loin', async () => {
    const { Exhibit, station, gallery } = await charger()
    const { index, stop, position, rotationY } = station((s) => s.kind === 'piece' && s.piece.sculpture === 'trouNoir')
    gallery.focus = index + 2
    const { scene, demonter, images } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    await images(2)
    const { flotte } = vitrine(scene)
    const hauteur = flotte.position.y
    await images(60)
    expect(flotte.position.y).toBe(hauteur)
    await demonter()
  })

  it('rend sa plaque et ses matières à la carte graphique quand on quitte le musée', async () => {
    const { Exhibit, station } = await charger({ search: '?tier=medium' })
    const { index, stop, position, rotationY } = station(estSouvenir)
    const { scene, demonter } = await monter(<Exhibit stop={stop} index={index} position={position} rotationY={rotationY} />)
    const v = vitrine(scene)
    const [texture, verre, poussiere] = [vi.fn(), vi.fn(), vi.fn()]
    ;(v.plaque.material as MeshBasicMaterial).map!.addEventListener('dispose', texture)
    v.verre.material.addEventListener('dispose', verre)
    v.poussiere!.geometry.addEventListener('dispose', poussiere)
    await demonter()
    expect(texture).toHaveBeenCalled()
    expect(verre).toHaveBeenCalled()
    expect(poussiere).toHaveBeenCalled()
  })
})
