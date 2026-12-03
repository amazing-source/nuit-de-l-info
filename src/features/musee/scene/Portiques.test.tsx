import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, type InstancedMesh, type Mesh, type MeshBasicMaterial } from 'three'
import { fauxDocument, monter } from '../../../test/fibre'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  const dessin = fauxDocument()
  const [{ default: Portiques }, { construirePortiques }, { trajet }, { useVisit }, stops] = await Promise.all([
    import('./Portiques'),
    import('../portiques'),
    import('../trajet'),
    import('../state'),
    import('../data/stops'),
  ])
  const portiques = construirePortiques()
  // La première barre lumineuse du portique d'une année : les barres sont rangées portique après portique.
  const premiereBarre = (annee: number) => {
    const rang = portiques.findIndex((p) => p.annee === annee)
    return portiques.slice(0, rang).reduce((somme, p) => somme + p.morceaux.filter(Boolean).length, 0)
  }
  return { Portiques, portiques, premiereBarre, trajet, useVisit, dessin, ...stops }
}

const lesBarres = (scene: { children: object[] }) => scene.children.find((objet) => (objet as InstancedMesh).isInstancedMesh) as InstancedMesh
const lesPanneaux = (scene: { children: object[] }) => scene.children.filter((objet) => (objet as Mesh).isMesh && !(objet as InstancedMesh).isInstancedMesh) as Mesh[]
const couleur = (barres: InstancedMesh, i: number) => {
  const c = new Color()
  barres.getColorAt(i, c)
  return c
}

afterEach(() => vi.unstubAllGlobals())

describe('les portiques dans la scène', () => {
  it('dessine toutes les barres en un seul objet, et écrit chaque année sur son panneau', async () => {
    const { Portiques, portiques, dessin, DEBUT, FIN } = await charger()
    const { scene, demonter } = await monter(<Portiques />)
    const barres = lesBarres(scene)
    expect(barres.count).toBe(portiques.reduce((somme, p) => somme + p.morceaux.filter(Boolean).length, 0))
    expect(lesPanneaux(scene)).toHaveLength(portiques.length)
    expect(dessin.textes).toContain(String(DEBUT))
    expect(dessin.textes).toContain(String(FIN))
    await demonter()
  })

  it('en mode sobre, n’écrit que les années des stations', async () => {
    const { Portiques, portiques } = await charger({ search: '?tier=low' })
    const { scene, demonter } = await monter(<Portiques />)
    const majeurs = portiques.filter((p) => p.majeur).length
    expect(majeurs).toBeGreaterThan(5)
    expect(lesPanneaux(scene)).toHaveLength(majeurs)
    await demonter()
  })

  it('teinte chaque portique à la couleur de son époque, et le présent en orange', async () => {
    const { Portiques, premiereBarre, MAINTENANT } = await charger()
    const { scene, demonter } = await monter(<Portiques />)
    const barres = lesBarres(scene)
    const archives = couleur(barres, premiereBarre(2010))
    const cosmos = couleur(barres, premiereBarre(2018))
    const present = couleur(barres, premiereBarre(MAINTENANT))
    // L'ambre des archives tire sur le rouge, le bleu des années du ciel sur le bleu.
    expect(archives.r).toBeGreaterThan(archives.b)
    expect(cosmos.b).toBeGreaterThan(cosmos.r)
    // Le présent est à la couleur du musée : orange vif.
    expect(present.r).toBeGreaterThan(0.8)
    expect(present.r).toBeGreaterThan(present.g * 2)
    await demonter()
  })

  it('allume en orange le portique d’un souvenir ancré, et éteint celui d’un souvenir effacé', async () => {
    const { Portiques, premiereBarre, useVisit, SOUVENIRS, PRESENT } = await charger()
    const { scene, demonter, images } = await monter(<Portiques />)
    const barres = lesBarres(scene)
    const [ancre, perdu] = [SOUVENIRS[0], SOUVENIRS[1]]
    const avant = couleur(barres, premiereBarre(ancre.year))
    const allume = couleur(barres, premiereBarre(perdu.year))
    useVisit.getState().ancrer(ancre.id)
    // Le second s'efface : on entre dans l'aile du futur et on laisse passer beaucoup de temps.
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(100000)
    await images(1)
    const apres = couleur(barres, premiereBarre(ancre.year))
    expect(apres.getHex()).not.toBe(avant.getHex())
    expect(apres.r).toBeGreaterThan(0.8)
    expect(apres.r).toBeGreaterThan(apres.b * 4)
    // Éteint : il n'en reste qu'une trace, bien plus sombre qu'avant.
    const eteint = couleur(barres, premiereBarre(perdu.year))
    expect(Math.max(eteint.r, eteint.g, eteint.b)).toBeLessThan(0.06)
    expect(Math.max(eteint.r, eteint.g, eteint.b)).toBeLessThan(Math.max(allume.r, allume.g, allume.b) / 4)
    await demonter()
  })

  it('s’estompe quand l’embarcation est à l’arrêt, et revient quand elle roule', async () => {
    const { Portiques, trajet } = await charger()
    const { scene, demonter, images } = await monter(<Portiques />)
    const matiere = lesBarres(scene).material as MeshBasicMaterial
    const panneau = lesPanneaux(scene)[0].material as MeshBasicMaterial
    trajet.v = 0
    await images(240)
    expect(matiere.opacity).toBeCloseTo(0.35, 1)
    expect(panneau.opacity).toBeCloseTo(0.35, 1)
    trajet.v = 12
    await images(8)
    // Le retour est progressif : après quelques images, on n'y est pas encore.
    expect(matiere.opacity).toBeGreaterThan(0.36)
    expect(matiere.opacity).toBeLessThan(0.9)
    await images(240)
    expect(matiere.opacity).toBeCloseTo(1, 1)
    await demonter()
  })

  it('libère ses textures quand on quitte le musée', async () => {
    const { Portiques } = await charger()
    const { scene, demonter } = await monter(<Portiques />)
    const matiere = lesPanneaux(scene)[0].material as MeshBasicMaterial
    const liberee = vi.fn()
    matiere.addEventListener('dispose', liberee)
    await demonter()
    expect(liberee).toHaveBeenCalled()
  })
})
