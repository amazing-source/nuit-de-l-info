import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, DoubleSide, Matrix4, Vector3, type InstancedMesh, type MeshStandardMaterial, type Object3D } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxMobilier } from '../../../test/modeles'
import { fauxNavigateur } from '../../../test/navigateur'

async function charger({ sauf = [] as string[] } = {}) {
  fauxNavigateur()
  fauxDocument()
  // Le même fichier à chaque appel, comme le cache du vrai useGLTF.
  const fichier = fauxMobilier(sauf)
  const charges = fauxDrei(() => fichier)
  const [{ Mobilier, Voie }, { construirePortiques }, { trajet }, { useVisit }, { useQuality }, { epoqueDe }, voie, stops, { PAPER }] = await Promise.all([
    import('./Mobilier'),
    import('../portiques'),
    import('../trajet'),
    import('../state'),
    import('../../../lib/quality'),
    import('../epoques'),
    import('../voie'),
    import('../data/stops'),
    import('./commun'),
  ])
  // Les places des pièces, comme les calcule la réserve : null pour les stations sans pièce.
  const places = stops.STOPS.map((stop, index) => (stop.kind === 'piece' ? voie.placeDe(index) : null))
  return { Mobilier, Voie, construirePortiques, trajet, useVisit, useQuality, epoqueDe, places, fichier, charges, PAPER, ...voie, ...stops }
}

// Un dessin par matière du fichier : on le retrouve au nom de sa matière.
const dessin = (scene: { children: object[] }, matiere: string) =>
  scene.children.find((objet) => (objet as InstancedMesh).isInstancedMesh && ((objet as InstancedMesh).material as MeshStandardMaterial).name === matiere) as
    | InstancedMesh
    | undefined
const couleur = (lot: InstancedMesh, i: number) => {
  const c = new Color()
  lot.getColorAt(i, c)
  return c
}
const place = (lot: InstancedMesh, i: number) => {
  const matrice = new Matrix4()
  lot.getMatrixAt(i, matrice)
  return new Vector3().setFromMatrixPosition(matrice)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('le mobilier modelé dans Blender', () => {
  it('pose un socle et un projecteur par pièce, et prévient la réserve qu’il est prêt', async () => {
    const { Mobilier, places, charges } = await charger()
    const pret = vi.fn()
    const { scene, demonter } = await monter(<Mobilier places={places} onPret={pret} />)
    const pieces = places.flatMap((p, index) => (p ? [{ ...p, index }] : []))
    expect(charges).toContain('/models/mobilier.glb')
    expect(dessin(scene, 'Socle')!.count).toBe(pieces.length)
    expect(dessin(scene, 'Projecteur')!.count).toBe(pieces.length)
    expect(pret).toHaveBeenCalledTimes(1)
    // Le socle est au pied de la pièce, le projecteur accroché 5,35 m au-dessus.
    const socle = place(dessin(scene, 'Socle')!, 0)
    const projecteur = place(dessin(scene, 'Lueur_projecteur')!, 0)
    expect(socle.distanceTo(pieces[0].position)).toBeLessThan(1e-4)
    expect(projecteur.y - pieces[0].position.y).toBeCloseTo(5.35, 4)
    await demonter()
  })

  it('teinte la lentille de chaque projecteur à la couleur de l’époque de sa pièce, pas sa monture', async () => {
    const { Mobilier, places, STOPS, epoqueDe, PAPER } = await charger()
    const { scene, demonter } = await monter(<Mobilier places={places} onPret={() => {}} />)
    const lentilles = dessin(scene, 'Lueur_projecteur')!
    const indices = places.flatMap((p, index) => (p ? [index] : []))
    const teintes = new Set<number>()
    indices.forEach((index, i) => {
      const stop = STOPS[index]
      if (stop.kind !== 'piece') throw new Error('pièce attendue')
      const attendue = new Color(epoqueDe(stop.piece.year).accent).lerp(new Color(PAPER), 0.45)
      expect(couleur(lentilles, i).getHex()).toBe(attendue.getHex())
      teintes.add(attendue.getHex())
    })
    // Plusieurs époques, plusieurs couleurs.
    expect(teintes.size).toBeGreaterThan(1)
    expect(dessin(scene, 'Projecteur')!.instanceColor).toBeNull()
    await demonter()
  })

  it('dresse deux montants et une traverse par portique, sauf ceux que le futur a effacés', async () => {
    const { Mobilier, places, construirePortiques } = await charger()
    const { scene, demonter } = await monter(<Mobilier places={places} onPret={() => {}} />)
    const portiques = construirePortiques()
    const montants = portiques.reduce((somme, p) => somme + Number(p.morceaux[0]) + Number(p.morceaux[1]), 0)
    const traverses = portiques.filter((p) => p.morceaux[2]).length
    expect(dessin(scene, 'Montant')!.count).toBe(montants)
    expect(dessin(scene, 'Lisere_traverse')!.count).toBe(traverses)
    expect(traverses).toBeLessThan(portiques.length)
    // Les portiques doivent pouvoir s'estomper : leurs matières acceptent la transparence.
    expect((dessin(scene, 'Montant')!.material as MeshStandardMaterial).transparent).toBe(true)
    await demonter()
  })

  it('allume en orange la traverse d’un souvenir ancré, et éteint celle d’un souvenir effacé', async () => {
    const { Mobilier, places, construirePortiques, useVisit, SOUVENIRS, PRESENT } = await charger()
    const { scene, demonter, images } = await monter(<Mobilier places={places} onPret={() => {}} />)
    const lisere = dessin(scene, 'Lisere_traverse')!
    const avecTraverse = construirePortiques().filter((p) => p.morceaux[2])
    const rang = (annee: number) => avecTraverse.findIndex((p) => p.annee === annee)
    const [ancre, perdu] = [SOUVENIRS[0], SOUVENIRS[1]]
    expect(rang(ancre.year)).toBeGreaterThanOrEqual(0)
    const avant = couleur(lisere, rang(ancre.year))
    const allume = couleur(lisere, rang(perdu.year))
    useVisit.getState().ancrer(ancre.id)
    useVisit.getState().setActive(PRESENT + 1)
    useVisit.getState().tick(100000)
    await images(1)
    const apres = couleur(lisere, rang(ancre.year))
    expect(apres.getHex()).not.toBe(avant.getHex())
    expect(apres.r).toBeGreaterThan(0.8)
    expect(apres.r).toBeGreaterThan(apres.b * 4)
    const eteint = couleur(lisere, rang(perdu.year))
    expect(Math.max(eteint.r, eteint.g, eteint.b)).toBeLessThan(0.06)
    expect(Math.max(eteint.r, eteint.g, eteint.b)).toBeLessThan(Math.max(allume.r, allume.g, allume.b) / 4)
    await demonter()
  })

  it('estompe les portiques à l’arrêt, les rallume quand l’embarcation roule, et ne bouge plus pendant une pause', async () => {
    const { Mobilier, places, trajet, useQuality } = await charger()
    const { scene, demonter, images } = await monter(<Mobilier places={places} onPret={() => {}} />)
    const matiere = dessin(scene, 'Montant')!.material as MeshStandardMaterial
    trajet.v = 0
    await images(240)
    expect(matiere.opacity).toBeCloseTo(0.35, 1)
    trajet.v = 12
    await images(240)
    expect(matiere.opacity).toBeCloseTo(1, 1)
    useQuality.getState().togglePaused()
    trajet.v = 0
    await images(240)
    expect(matiere.opacity).toBeCloseTo(1, 1)
    await demonter()
  })

  it('libère ses instances quand on quitte le musée', async () => {
    const { Mobilier, places } = await charger()
    const { scene, demonter } = await monter(<Mobilier places={places} onPret={() => {}} />)
    const dessins = scene.children.filter((objet) => (objet as InstancedMesh).isInstancedMesh)
    const liberes = vi.fn()
    dessins.forEach((objet) => objet.addEventListener('dispose', liberes))
    await demonter()
    expect(dessins.length).toBe(7)
    expect(liberes).toHaveBeenCalledTimes(dessins.length)
  })

  it('ne pose que ce que le fichier contient', async () => {
    const { Mobilier, places, construirePortiques } = await charger({ sauf: ['socle', 'portique_traverse'] })
    const pret = vi.fn()
    const { scene, demonter } = await monter(<Mobilier places={places} onPret={pret} />)
    expect(dessin(scene, 'Socle')).toBeUndefined()
    expect(dessin(scene, 'Lisere_traverse')).toBeUndefined()
    expect(dessin(scene, 'Montant')!.count).toBeGreaterThan(construirePortiques().length)
    expect(pret).toHaveBeenCalledTimes(1)
    await demonter()
  })
})

describe('la voie modelée dans Blender', () => {
  it('pose un tronçon de rail par mètre, plus pâle après 2026, et des traverses qui manquent dans le futur', async () => {
    const { Voie, LONGUEUR, DISTANCES, PRESENT, charges } = await charger()
    const { scene, demonter } = await monter(<Voie onWagon={() => {}} />)
    expect(charges).toContain('/models/voie.glb')
    const rails = dessin(scene, 'Rail')!
    const metres: number[] = []
    for (let d = 0.5; d <= LONGUEUR; d += 1) metres.push(d)
    expect(rails.count).toBe(metres.length)
    const passe = metres.filter((d) => d <= DISTANCES[PRESENT]).length
    expect(couleur(rails, 0).getHex()).toBe(0xffffff)
    expect(couleur(rails, passe - 1).getHex()).toBe(0xffffff)
    expect(couleur(rails, passe).r).toBeCloseTo(0.42, 2)
    expect(couleur(rails, metres.length - 1).r).toBeCloseTo(0.42, 2)
    // Toutes les traverses du passé sont là ; dans le futur, il en manque.
    const traverses = dessin(scene, 'Bois')!.count
    expect(traverses).toBeGreaterThanOrEqual(passe)
    expect(traverses).toBeLessThan(metres.length)
    // Vu de près, on dessine les deux faces de chaque matière.
    expect((rails.material as MeshStandardMaterial).side).toBe(DoubleSide)
    await demonter()
  })

  it('confie à la caméra une copie de l’embarcation, ramenée à l’origine', async () => {
    const { Voie, fichier } = await charger()
    const recu: Object3D[] = []
    const { demonter } = await monter(<Voie onWagon={(wagon) => recu.push(wagon)} />)
    expect(recu).toHaveLength(1)
    const original = fichier.getObjectByName('wagon')!
    expect(original.position.x).not.toBe(0)
    expect(recu[0]).not.toBe(original)
    expect(recu[0].name).toBe('wagon')
    expect(recu[0].position.toArray()).toEqual([0, 0, 0])
    await demonter()
  })

  it('sans embarcation ni traverses dans le fichier, garde les rails et ne prévient personne', async () => {
    const { Voie } = await charger({ sauf: ['wagon', 'traverse'] })
    const recu = vi.fn()
    const { scene, demonter } = await monter(<Voie onWagon={recu} />)
    expect(recu).not.toHaveBeenCalled()
    expect(dessin(scene, 'Rail')).toBeDefined()
    expect(dessin(scene, 'Bois')).toBeUndefined()
    await demonter()
  })
})
