import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import type { Pose } from '../decor'
import { EPOQUES } from '../epoques'
import { eclairer, fichierDe, fichiersDe, lotsDe, placer, placerFlaques } from './lots'

const pose = (modele: string, x: number, z: number, plus: Partial<Pose> = {}): Pose => ({
  modele,
  position: new Vector3(x, 0, z),
  rotationY: 0,
  echelle: 1,
  vol: false,
  ...plus,
})

// Où se trouve la copie n° i d'un dessin par instances, et à quelle taille.
function copie(dessin: InstancedMesh, i: number) {
  const matrice = new Matrix4()
  dessin.getMatrixAt(i, matrice)
  const position = new Vector3()
  const tour = new Quaternion()
  const taille = new Vector3()
  matrice.decompose(position, tour, taille)
  return { position, tour, taille }
}

// Un faux fichier de kit, rangé comme ceux de Blender : les modèles côte à côte, chacun à sa place sur une ligne.
// « prop_tour » a deux matières, donc deux morceaux, dont un posé un mètre plus haut ; « prop_caisse » n'en a qu'une.
function fauxKit() {
  const forme = new BoxGeometry(1, 1, 1)
  const tour = new Group()
  tour.name = 'prop_tour'
  tour.position.set(12, 0, 0)
  const pied = new Mesh(forme, new MeshStandardMaterial({ color: '#804020' }))
  pied.name = 'prop_tour_1'
  const lampe = new Mesh(forme, new MeshStandardMaterial({ color: '#ffaa00', emissive: '#ffaa00' }))
  lampe.name = 'prop_tour_2'
  lampe.position.set(0, 1, 0)
  tour.add(pied, lampe)
  const caisse = new Mesh(forme, new MeshStandardMaterial({ color: '#336699' }))
  caisse.name = 'prop_caisse'
  caisse.position.set(20, 0, 0)
  const scene = new Group()
  scene.add(tour, caisse)
  return { scene, pied, lampe, caisse }
}

describe('éclairer une matière du décor', () => {
  it('fait rayonner une matière sombre dans sa propre couleur, à mi-force', () => {
    const bois = new MeshStandardMaterial({ color: '#804020', metalness: 0.9 })
    eclairer(bois)
    expect(bois.emissive.getHexString()).toBe(bois.color.getHexString())
    expect(bois.emissiveIntensity).toBe(0.5)
    // Un métal pur resterait noir sans rien à refléter : on le ramène à mi-chemin.
    expect(bois.metalness).toBe(0.5)
  })

  it('garde l’écart entre une lampe et un voyant, en doublant les deux, sans dépasser le plafond', () => {
    const voyant = new MeshStandardMaterial({ emissive: '#00ff00', emissiveIntensity: 1 })
    const lampe = new MeshStandardMaterial({ emissive: '#ffaa00', emissiveIntensity: 1.4 })
    const phare = new MeshStandardMaterial({ emissive: '#ffffff', emissiveIntensity: 3 })
    for (const matiere of [voyant, lampe, phare]) eclairer(matiere)
    expect(voyant.emissiveIntensity).toBe(2)
    expect(lampe.emissiveIntensity).toBeCloseTo(2.8, 6)
    expect(phare.emissiveIntensity).toBe(3.2)
    // Sa couleur de lumière n'est pas remplacée par sa couleur de fond.
    expect(voyant.emissive.getHexString()).toBe('00ff00')
  })

  it('laisse au mobilier, vu de près, la force choisie dans Blender', () => {
    const lisere = new MeshStandardMaterial({ emissive: '#ff5a1f', emissiveIntensity: 2 })
    const corps = new MeshStandardMaterial({ color: '#202024' })
    eclairer(lisere, 1)
    eclairer(corps, 1)
    expect(lisere.emissiveIntensity).toBe(2)
    // Une matière sombre rayonne un peu moins que dans le décor : elle est sous les yeux du visiteur.
    expect(corps.emissiveIntensity).toBe(0.35)
  })

  it('ne s’applique qu’une fois : un kit partagé par deux époques ne brille pas deux fois plus', () => {
    const lampe = new MeshStandardMaterial({ emissive: '#ffaa00', emissiveIntensity: 1 })
    eclairer(lampe)
    eclairer(lampe)
    expect(lampe.emissiveIntensity).toBe(2)
  })

  it('fait assombrir cette lumière par les ombres cuites dans Blender', () => {
    const matiere = new MeshStandardMaterial()
    eclairer(matiere)
    const shader = { fragmentShader: 'avant\n#include <emissivemap_fragment>\naprès' }
    matiere.onBeforeCompile(shader as never, null as never)
    expect(shader.fragmentShader).toContain('#include <emissivemap_fragment>')
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance *= vColor.rgb')
    expect(shader.fragmentShader.indexOf('totalEmissiveRadiance')).toBeGreaterThan(shader.fragmentShader.indexOf('emissivemap_fragment'))
  })
})

describe('les lots d’un kit', () => {
  it('fait un lot par matière de chaque modèle posé, avec autant de copies que de poses', () => {
    const { scene, pied, lampe, caisse } = fauxKit()
    const poses = [pose('prop_tour', 0, 5), pose('prop_tour', 30, 5), pose('prop_tour', 60, 5), pose('prop_caisse', 4, -3)]
    const lots = lotsDe(scene, poses)
    expect(lots).toHaveLength(3)
    expect(lots.map((lot) => lot.dessin.count)).toEqual([3, 3, 1])
    // Les copies partagent la forme et la matière de l'original.
    expect(lots.map((lot) => lot.dessin.material)).toEqual([pied.material, lampe.material, caisse.material])
    expect(lots[0].dessin.geometry).toBe(pied.geometry)
  })

  it('pose chaque copie à la place du plan, pas à celle du fichier', () => {
    const { scene } = fauxKit()
    const lots = lotsDe(scene, [pose('prop_tour', 0, 5), pose('prop_tour', 30, 7, { echelle: 2 })])
    // Dans le fichier la tour est à x = 12 : cette place-là ne compte pas.
    expect(copie(lots[0].dessin, 0).position.toArray()).toEqual([0, 0, 5])
    expect(copie(lots[0].dessin, 1).position.toArray()).toEqual([30, 0, 7])
    expect(copie(lots[0].dessin, 1).taille.x).toBeCloseTo(2, 6)
    // La lampe reste un mètre au-dessus du pied, et deux mètres quand le modèle est deux fois plus grand.
    expect(copie(lots[1].dessin, 0).position.y).toBeCloseTo(1, 6)
    expect(copie(lots[1].dessin, 1).position.y).toBeCloseTo(2, 6)
  })

  it('tourne le modèle entier sur lui-même, morceaux compris', () => {
    const { scene, lampe } = fauxKit()
    lampe.position.set(1, 0, 0)
    const [, lot] = lotsDe(scene, [pose('prop_tour', 0, 0, { rotationY: Math.PI / 2 })])
    // Un quart de tour autour de la verticale : ce qui était à droite passe derrière.
    const { position } = copie(lot.dessin, 0)
    expect(position.x).toBeCloseTo(0, 6)
    expect(position.z).toBeCloseTo(-1, 6)
  })

  it('ignore une pose dont le modèle n’est pas dans ce fichier, et un modèle qui n’est posé nulle part', () => {
    const { scene } = fauxKit()
    expect(lotsDe(scene, [pose('prop_absent', 0, 0)])).toHaveLength(0)
    expect(lotsDe(scene, [pose('prop_caisse', 0, 0)])).toHaveLength(1)
  })

  it('éclaire les matières du kit au passage', () => {
    const { scene, pied } = fauxKit()
    lotsDe(scene, [pose('prop_tour', 0, 0)])
    expect((pied.material as MeshStandardMaterial).emissiveIntensity).toBe(0.5)
  })
})

describe('ce qui flotte et ce qui est posé', () => {
  it('laisse immobile ce qui est posé au sol, et le range pour savoir s’il est dans le champ', () => {
    const { scene } = fauxKit()
    const [lot] = lotsDe(scene, [pose('prop_caisse', 4, -3)])
    expect(lot.vol).toBe(false)
    expect(lot.dessin.frustumCulled).toBe(true)
    expect(lot.dessin.boundingSphere).not.toBeNull()
    placer(lot, 120)
    expect(copie(lot.dessin, 0).position.toArray()).toEqual([4, 0, -3])
  })

  it('fait monter, descendre et tourner ce qui flotte, chacun à son rythme, sans jamais le déplacer de côté', () => {
    const { scene } = fauxKit()
    const hauteur = 8
    const enVol = [0, 1, 2].map((i) => pose('prop_caisse', i * 10, 2, { vol: true, position: new Vector3(i * 10, hauteur, 2) }))
    const [lot] = lotsDe(scene, enVol)
    expect(lot.vol).toBe(true)
    // Il bouge sans cesse : on ne cherche pas à savoir s'il est dans le champ.
    expect(lot.dessin.frustumCulled).toBe(false)
    const avant = lot.dessin.instanceMatrix.version
    const hauteurs = new Set<string>()
    for (const t of [0, 3, 7, 12, 40]) {
      placer(lot, t)
      for (const i of [0, 1, 2]) {
        const { position } = copie(lot.dessin, i)
        expect(position.x).toBeCloseTo(i * 10, 6)
        expect(position.z).toBeCloseTo(2, 6)
        expect(Math.abs(position.y - hauteur)).toBeLessThanOrEqual(0.6 + 1e-6)
        hauteurs.add(`${i}:${position.y.toFixed(3)}`)
      }
    }
    // Les hauteurs changent d'un instant à l'autre, et la carte graphique est prévenue à chaque fois.
    expect(hauteurs.size).toBeGreaterThan(10)
    expect(lot.dessin.instanceMatrix.version).toBeGreaterThan(avant)
    // Au même instant, deux copies ne sont pas à la même hauteur.
    placer(lot, 3)
    expect(copie(lot.dessin, 0).position.y).not.toBeCloseTo(copie(lot.dessin, 1).position.y, 3)
  })
})

describe('les flaques de lumière', () => {
  it('pose un disque à plat sous chaque modèle, juste au-dessus du sol, à sa mesure', () => {
    const auSol = [pose('prop_caisse', 4, -3), pose('prop_tour', 9, 1, { echelle: 1.2 })]
    const flaques = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), auSol.length)
    placerFlaques(flaques, auSol)
    const [petite, grande] = [copie(flaques, 0), copie(flaques, 1)]
    expect(petite.position.x).toBeCloseTo(4, 6)
    expect(petite.position.z).toBeCloseTo(-3, 6)
    expect(petite.position.y).toBeCloseTo(0.03, 6)
    expect(petite.taille.x).toBeCloseTo(5.2, 5)
    expect(grande.taille.x).toBeCloseTo(5.2 * 1.2, 5)
    // À plat : ce qui pointait vers le visiteur pointe maintenant vers le ciel.
    const versLeCiel = new Vector3(0, 0, 1).applyQuaternion(petite.tour)
    expect(versLeCiel.y).toBeCloseTo(1, 6)
  })
})

describe('les fichiers d’une époque', () => {
  it('prend chaque modèle dans son fichier à lui, ou à défaut dans le kit de l’époque', () => {
    for (const epoque of EPOQUES) {
      for (const modele of epoque.decor.modeles) expect(fichierDe(epoque, modele)).toBe(modele.fichier ?? epoque.decor.fichier)
      const fichiers = fichiersDe(epoque)
      // Aucun fichier en double : un fichier n'est chargé qu'une fois par époque.
      expect(new Set(fichiers).size).toBe(fichiers.length)
      expect(fichiers).toContain(epoque.decor.fichier)
      for (const fichier of fichiers) expect(fichier).toMatch(/^\/models\/decor-[a-z]+\.glb$/)
    }
  })
})
