import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, Vector3, type Fog, type HemisphereLight, type LineSegments, type Points, type ShaderMaterial } from 'three'
import { fauxDocument, monter } from '../../../test/fibre'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'

async function charger(machine: Machine = {}) {
  fauxNavigateur(machine)
  fauxDocument()
  const [ciel, { trajet, gallery }, { EPOQUES }, { useQuality }, voie, stops] = await Promise.all([
    import('./Ciel'),
    import('../trajet'),
    import('../epoques'),
    import('../../../lib/quality'),
    import('../voie'),
    import('../data/stops'),
  ])
  return { ...ciel, trajet, gallery, EPOQUES, useQuality, ...voie, ...stops }
}

const lesPoints = (scene: { children: object[] }) => scene.children.filter((objet) => (objet as Points).isPoints) as Points[]
const lesTraits = (scene: { children: object[] }) => scene.children.find((objet) => (objet as LineSegments).isLineSegments) as LineSegments
const hex = (couleur: string) => new Color(couleur).getHexString()

afterEach(() => vi.unstubAllGlobals())

describe('les étoiles', () => {
  it('dessine chaque étoile deux fois : un point, et un trait prêt à s’étirer', async () => {
    const { Etoiles } = await charger()
    const { scene, demonter } = await monter(<Etoiles />)
    const etoiles = lesPoints(scene)[0].geometry.getAttribute('position').count
    expect(etoiles).toBe(3700)
    expect(lesTraits(scene).geometry.getAttribute('position').count).toBe(etoiles * 2)
    await demonter()
  })

  it('en met trois fois moins en mode sobre', async () => {
    const { Etoiles } = await charger({ search: '?tier=low' })
    const { scene, demonter } = await monter(<Etoiles />)
    expect(lesPoints(scene)[0].geometry.getAttribute('position').count).toBe(1250)
    await demonter()
  })

  it('reste un ciel de points à l’arrêt, et devient un faisceau de traits à grande vitesse', async () => {
    const { Etoiles, trajet, poseA, DISTANCES } = await charger()
    const { scene, demonter, images } = await monter(<Etoiles />)
    const { uForce, uTrainee } = (lesTraits(scene).material as ShaderMaterial).uniforms
    trajet.d = DISTANCES[4]
    trajet.v = 0
    await images(1)
    expect(uForce.value).toBe(0)
    expect(uTrainee.value.length()).toBe(0)

    // À vitesse moyenne, les traits commencent à peine à paraître.
    trajet.v = 13
    await images(1)
    expect(uForce.value).toBeGreaterThan(0)
    expect(uForce.value).toBeLessThan(1)

    // À pleine vitesse : des traits de dix-huit mètres, tirés vers l'avant de la voie.
    trajet.v = 30
    await images(1)
    expect(uForce.value).toBe(1)
    expect(uTrainee.value.length()).toBeCloseTo(18, 5)
    const position = new Vector3()
    const direction = new Vector3()
    poseA(trajet.d, position, direction)
    expect(uTrainee.value.clone().normalize().dot(direction)).toBeCloseTo(1, 5)

    // En marche arrière, ils partent de l'autre côté.
    trajet.v = -30
    await images(1)
    expect(uTrainee.value.clone().normalize().dot(direction)).toBeCloseTo(-1, 5)
    await demonter()
  })

  it('ne tire jamais un trait de plus de trente mètres, et aucun pendant une pause', async () => {
    const { Etoiles, trajet, useQuality } = await charger()
    const { scene, demonter, images } = await monter(<Etoiles />)
    const { uForce, uTrainee } = (lesTraits(scene).material as ShaderMaterial).uniforms
    trajet.v = 400
    await images(1)
    expect(uTrainee.value.length()).toBeCloseTo(30, 5)
    useQuality.getState().togglePaused()
    await images(1)
    expect(uForce.value).toBe(0)
    expect(uTrainee.value.length()).toBe(0)
    await demonter()
  })
})

describe('l’air des époques', () => {
  it('fait flotter les grains de chaque époque à ses deux couleurs', async () => {
    const { Airs, EPOQUES } = await charger()
    const { scene, demonter } = await monter(<Airs />)
    const nuages = lesPoints(scene)
    expect(nuages).toHaveLength(EPOQUES.length)
    nuages.forEach((nuage, i) => {
      const epoque = EPOQUES[i]
      const { uColor, uColor2, uDerive, uScintille } = (nuage.material as ShaderMaterial).uniforms
      expect(nuage.geometry.getAttribute('position').count).toBe(epoque.air.grains)
      expect(uColor.value.getHexString()).toBe(hex(epoque.accent))
      expect(uColor2.value.getHexString()).toBe(hex(epoque.second))
      expect(uDerive.value.toArray()).toEqual(epoque.air.derive)
      expect(uScintille.value).toBe(epoque.air.scintille)
      // Tous les grains flottent dans une bande de treize mètres, du sol au-dessus des portiques.
      const y = Array.from({ length: epoque.air.grains }, (_, n) => nuage.geometry.getAttribute('position').getY(n))
      expect(Math.min(...y)).toBeGreaterThanOrEqual(-2)
      expect(Math.max(...y)).toBeLessThanOrEqual(11)
    })
    await demonter()
  })

  it('reste près de la voie, dans le tronçon de son époque', async () => {
    const { Airs, EPOQUES, poseA, LONGUEUR } = await charger()
    const { scene, demonter } = await monter(<Airs />)
    const { tronconDe } = await import('../decor')
    const point = new Vector3()
    const direction = new Vector3()
    const voie = Array.from({ length: Math.ceil(LONGUEUR) + 1 }, (_, d) => {
      poseA(Math.min(d, LONGUEUR), point, direction)
      return { d, x: point.x, z: point.z }
    })
    lesPoints(scene).forEach((nuage, i) => {
      const [debut, fin] = tronconDe(EPOQUES[i])
      const positions = nuage.geometry.getAttribute('position')
      for (let n = 0; n < positions.count; n += 7) {
        const plusProche = voie.reduce((meilleur, p) => {
          const ecart = Math.hypot(p.x - positions.getX(n), p.z - positions.getZ(n))
          return ecart < meilleur.ecart ? { ecart, d: p.d } : meilleur
        }, { ecart: Infinity, d: 0 })
        expect(plusProche.ecart).toBeLessThanOrEqual(16.5)
        // Un virage peut rapprocher un grain d'un autre point de la voie : on tolère une vingtaine de mètres.
        expect(plusProche.d).toBeGreaterThanOrEqual(debut - 20)
        expect(plusProche.d).toBeLessThanOrEqual(fin + 20)
      }
    })
    await demonter()
  })

  it('allège l’air en mode sobre, et l’arrête pendant une pause', async () => {
    const { Airs, EPOQUES, useQuality } = await charger({ search: '?tier=low' })
    const { scene, demonter, images } = await monter(<Airs />)
    const nuage = lesPoints(scene)[0]
    expect(nuage.geometry.getAttribute('position').count).toBe(Math.round(EPOQUES[0].air.grains * 0.4))
    const { uTime } = (nuage.material as ShaderMaterial).uniforms
    await images(30)
    const avant = uTime.value
    expect(avant).toBeGreaterThan(0)
    useQuality.getState().togglePaused()
    await images(30)
    expect(uTime.value).toBe(avant)
    await demonter()
  })
})

describe('la teinte de l’obscurité', () => {
  const decor = (fond: string) => (
    <>
      <color attach="background" args={[fond]} />
      <fog attach="fog" args={[fond, 12, 62]} />
    </>
  )

  it('garde la teinte des archives à l’entrée, sans redemander d’image', async () => {
    const { Teinte, EPOQUES, gallery } = await charger()
    gallery.focus = 0
    const { scene, etat, demonter, images } = await monter(
      <>
        {decor(EPOQUES[0].fond)}
        <Teinte />
      </>,
    )
    const invalider = vi.spyOn(etat(), 'invalidate')
    await images(20)
    expect((scene.background as Color).getHexString()).toBe(hex(EPOQUES[0].fond))
    expect(invalider).not.toHaveBeenCalled()
    await demonter()
  })

  it('glisse vers la teinte de l’époque où l’on arrive : le fond, le brouillard et la lumière', async () => {
    const { Teinte, EPOQUES, gallery, stationDe } = await charger()
    gallery.focus = 0
    const { scene, demonter, images } = await monter(
      <>
        {decor(EPOQUES[0].fond)}
        <Teinte />
      </>,
    )
    const lumiere = scene.children.find((objet) => (objet as HemisphereLight).isHemisphereLight) as HemisphereLight
    expect(lumiere.color.getHexString()).toBe(hex(EPOQUES[0].accent))

    // On arrive en 2040, dans le monde réparé.
    const futur = EPOQUES[3]
    gallery.focus = stationDe(2040)
    await images(4)
    // Le changement est progressif : après quelques images, le fond n'y est pas encore.
    const enChemin = (scene.background as Color).getHexString()
    expect(enChemin).not.toBe(hex(EPOQUES[0].fond))
    expect(enChemin).not.toBe(hex(futur.fond))

    await images(600)
    expect((scene.background as Color).getHexString()).toBe(hex(futur.fond))
    expect((scene.fog as Fog).color.getHexString()).toBe(hex(futur.fond))
    // La lumière vient du ciel à la première couleur de l'époque, du sol à la seconde : elle y arrive tout à fait,
    // sans garder un reste de l'époque d'avant.
    expect(lumiere.color.getHexString()).toBe(hex(futur.accent))
    expect(lumiere.groundColor.getHexString()).toBe(hex(futur.second))
    await demonter()
  })
})
