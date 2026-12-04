import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, Vector3, type Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, type Object3D, type ShaderMaterial } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { objet } from '../../../test/modeles'
import { fauxNavigateur } from '../../../test/navigateur'

// La porte du présent dans la scène : le modèle de Blender, posé au bout de la voie, et son voile de lumière.

async function charger({ manquant = false } = {}) {
  fauxNavigateur()
  fauxDocument()
  // Le même fichier à chaque appel, comme le cache du vrai useGLTF.
  const fichier = objet('porte', ['Structure', 'Laiton', 'Lueur'])
  const charges = fauxDrei(() => {
    if (manquant) throw new Error('fichier introuvable')
    return fichier
  })
  const [{ default: Porte }, { trajet }, porte, voie, { SIGNAL }] = await Promise.all([
    import('./Porte'),
    import('../trajet'),
    import('../porte'),
    import('../voie'),
    import('./commun'),
  ])
  return { Porte, trajet, fichier, charges, SIGNAL, ...porte, ...voie }
}

// Le groupe de la porte, son voile (une matière à shader), son halo et sa lumière au sol.
function lire(scene: Object3D) {
  const groupe = scene.children.find((enfant) => (enfant as Group).isGroup) as Group
  const mailles = groupe.children.filter((enfant) => (enfant as Mesh).isMesh) as Mesh[]
  const voile = mailles.find((maille) => (maille.material as ShaderMaterial).isShaderMaterial)!
  const [halo, sol] = mailles.filter((maille) => maille !== voile)
  return { groupe, voile: voile.material as ShaderMaterial, halo: halo.material as MeshBasicMaterial, sol: sol.material as MeshBasicMaterial, mailleVoile: voile }
}

const lueurDe = (fichier: Object3D) => (fichier.children.find((maille) => ((maille as Mesh).material as MeshStandardMaterial).name === 'Lueur') as Mesh).material as MeshStandardMaterial

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('la porte du présent, dans la scène', () => {
  it('se tient au bout de la voie, huit mètres après la dernière station, face à l’embarcation qui arrive', async () => {
    const { Porte, charges, poseA, D_PORTE, D_SORTIE } = await charger()
    const { scene, demonter } = await monter(<Porte />)
    expect(charges).toContain('/models/porte.glb')
    const { groupe } = lire(scene)
    const position = new Vector3()
    const direction = new Vector3()
    poseA(D_PORTE, position, direction)
    expect(groupe.position.x).toBeCloseTo(position.x, 5)
    expect(groupe.position.z).toBeCloseTo(position.z, 5)
    // Le pied de la porte est au sol, 40 cm sous le niveau de la voie.
    expect(groupe.position.y).toBeCloseTo(position.y - 0.4, 5)
    // Son devant regarde vers la dernière station.
    const devant = new Vector3(0, 0, 1).applyEuler(groupe.rotation)
    const versLaStation = new Vector3()
    poseA(D_SORTIE, versLaStation, direction)
    versLaStation.sub(position).setY(0).normalize()
    expect(devant.dot(versLaStation)).toBeGreaterThan(0.99)
    await demonter()
  })

  it('teinte ses lumières à l’orange du musée, et laisse le bronze et le laiton comme dans Blender', async () => {
    const { Porte, fichier, SIGNAL } = await charger()
    const { demonter } = await monter(<Porte />)
    const lueur = lueurDe(fichier)
    expect(lueur.color.getHexString()).toBe(new Color(SIGNAL).getHexString())
    expect(lueur.emissive.getHexString()).toBe(new Color(SIGNAL).getHexString())
    const structure = (fichier.children[0] as Mesh).material as MeshStandardMaterial
    expect(structure.name).toBe('Structure')
    expect(structure.color.getHexString()).toBe('888888')
    await demonter()
  })

  it('n’est qu’une lueur de loin, s’allume dans les dernières stations, et déborde pendant la traversée', async () => {
    const { Porte, trajet, fichier, DISTANCES, D_SORTIE, D_PORTE } = await charger()
    const { scene, images, demonter } = await monter(<Porte />)
    const { voile, halo, sol } = lire(scene)
    const lueur = lueurDe(fichier)
    const mesurer = async (d: number) => {
      trajet.d = d
      await images(1)
      return { voile: voile.uniforms.uForce.value as number, halo: halo.opacity, sol: sol.opacity, lueur: lueur.emissiveIntensity }
    }
    const loin = await mesurer(DISTANCES[0])
    const devant = await mesurer(D_SORTIE)
    const passage = await mesurer(D_PORTE)
    expect(loin.voile).toBe(0)
    expect(loin.sol).toBe(0)
    expect(devant.voile).toBeCloseTo(0.9, 5)
    expect(passage.voile).toBeCloseTo(1, 5)
    for (const cle of ['halo', 'lueur'] as const) {
      expect(devant[cle]).toBeGreaterThan(loin[cle])
      expect(passage[cle]).toBeGreaterThan(devant[cle])
    }
    // Le voile ondule : son horloge avance avec les images.
    const avant = voile.uniforms.uTemps.value as number
    await images(3)
    expect(voile.uniforms.uTemps.value).toBeGreaterThan(avant)
    await demonter()
  })

  it('remplit l’anneau : un disque de la taille de l’ouverture, à la hauteur de son centre', async () => {
    const { Porte } = await charger()
    const { scene, demonter } = await monter(<Porte />)
    const { mailleVoile } = lire(scene)
    expect(mailleVoile.position.y).toBeCloseTo(2.35, 5)
    expect((mailleVoile.geometry as unknown as { parameters: { radius: number } }).parameters.radius).toBeCloseTo(2.41, 5)
    await demonter()
  })

  it('garde son voile et sa lueur si le modèle manque', async () => {
    const { Porte, trajet, D_SORTIE } = await charger({ manquant: true })
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { scene, images, demonter } = await monter(<Porte />)
    const { voile, groupe } = lire(scene)
    trajet.d = D_SORTIE
    await images(1)
    expect(voile.uniforms.uForce.value).toBeCloseTo(0.9, 5)
    // Aucun objet du modèle dans le groupe : seulement le voile, le halo et la lumière au sol.
    expect(groupe.children.every((enfant) => (enfant as Mesh).isMesh)).toBe(true)
    erreur.mockRestore()
    await demonter()
  })
})
