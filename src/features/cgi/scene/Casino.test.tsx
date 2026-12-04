import { afterEach, describe, expect, it, vi } from 'vitest'
import { Group, type InstancedMesh, type Mesh, type MeshStandardMaterial, type Object3D, type SpotLight } from 'three'
import { fauxDrei, monter } from '../../../test/fibre'
import { objet } from '../../../test/modeles'
import { fauxNavigateur, type Machine } from '../../../test/navigateur'
import { sequence } from '../test/salle'

// La table d'Obscura en 3D suit le jeu : on la monte avec le vrai React Three Fiber et un faux casino.glb,
// on joue, et on regarde où sont les cartes, les jetons, la roue et la lumière.

// casino.glb, tel que l'exporte tools/blender/pieces/casino.py : des objets nommés, une boîte par matière.
function fauxCasino() {
  const scene = new Group()
  for (const o of [
    objet('table', ['Tapis', 'Cuir', 'Bois', 'Laiton', 'Structure']),
    objet('cuve', ['Bois', 'Piste', 'Laiton']),
    objet('rotor', ['Case_rouge', 'Case_violet', 'Case_zero', 'Laiton', 'Bois']),
    objet('bille', ['Ivoire']),
    objet('jeton', ['Jeton', 'Jeton_lisere']),
    objet('sabot', ['Cuir', 'Laiton', 'Carte_dos']),
    objet('lampe', ['Structure', 'Lueur', 'Laiton']),
    objet('carte', ['Carte_face', 'Carte_dos', 'Carte_tranche']),
  ]) {
    o.position.x = scene.children.length * 2
    scene.add(o)
  }
  return scene
}

// Une fausse page : la toile 2D des faces de cartes accepte tout et ne dessine rien.
function fausseToile() {
  const reglages: Record<string | symbol, unknown> = {}
  const pinceau = new Proxy(reglages, {
    get: (cible, cle) => (cle in cible ? cible[cle] : () => undefined),
    set: (cible, cle, valeur) => {
      cible[cle] = valeur
      return true
    },
  })
  vi.stubGlobal('document', {
    hidden: false,
    documentElement: { toggleAttribute() {} },
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pinceau }),
    createElementNS: () => ({ style: {} }),
    addEventListener() {},
    removeEventListener() {},
  })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
}

async function ouvrir(machine: Machine = {}) {
  fauxNavigateur(machine)
  fausseToile()
  const fichier = fauxCasino()
  const charges = fauxDrei(() => fichier)
  const [{ CasinoScene }, { useGame }, { useWheel }, { useQuality }, { CARD_IDS }, layout] = await Promise.all([
    import('./Casino'),
    import('../store'),
    import('../roulette'),
    import('../../../lib/quality'),
    import('../ids'),
    import('./layout'),
  ])
  const table = await monter(<CasinoScene />)
  // La carte 3D d'un identifiant : les dix cartes suivent l'ordre de CARD_IDS.
  const carte = (id: (typeof CARD_IDS)[number]) => cartes(table.scene)[CARD_IDS.indexOf(id)]
  return { table, charges, carte, useGame, useWheel, useQuality, ...layout }
}

const nomme = (scene: Object3D, nom: string) => scene.getObjectByName(nom)!
// Les dix cartes : les groupes qui portent une copie du modèle « carte ».
const cartes = (scene: Object3D) => scene.children.filter((o) => o.children[0]?.name === 'carte')
const lots = (scene: Object3D) => scene.children.filter((o) => (o as InstancedMesh).isInstancedMesh) as InstancedMesh[]

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('la table d’Obscura en 3D', () => {
  it('pose le mobilier du fichier, sa lampe et ses dix cartes, rangées dans le sabot', async () => {
    const { table, charges, FELT, WHEEL } = await ouvrir()
    expect(charges).toEqual(['/models/casino.glb'])
    for (const nom of ['table', 'cuve', 'rotor', 'bille', 'sabot', 'lampe']) expect(nomme(table.scene, nom)).toBeDefined()
    expect(nomme(table.scene, 'cuve').position).toMatchObject({ x: WHEEL.x, y: FELT, z: WHEEL.z })
    expect(cartes(table.scene)).toHaveLength(10)
    await table.images(2)
    expect(cartes(table.scene).every((carte) => !carte.visible)).toBe(true)
    // Chaque carte a sa face peinte : une matière à elle, avec une texture.
    const faces = cartes(table.scene).map((carte) => (carte.children[0].children[0] as Mesh).material as MeshStandardMaterial)
    expect(new Set(faces).size).toBe(10)
    expect(faces.every((face) => face.map !== null)).toBe(true)
    await table.demonter()
  })

  it('donne trois cartes depuis le sabot : elles se retournent en se posant ; une carte gardée glisse vers le visiteur', async () => {
    const { table, carte, useGame, cardPose } = await ouvrir()
    useGame.getState().deal(sequence(0.5))
    const hand = useGame.getState().hand.map((dealt) => dealt.id)
    await table.images(150, 1 / 60)
    expect(cartes(table.scene).filter((une) => une.visible)).toHaveLength(3)
    for (const id of hand) {
      const pose = cardPose(id, hand, [])
      expect(carte(id).position.x).toBeCloseTo(pose.x, 2)
      expect(carte(id).position.z).toBeCloseTo(pose.z, 2)
      // Face visible : le modèle n'est plus retourné.
      expect(carte(id).children[0].rotation.z).toBeCloseTo(0, 1)
    }

    useGame.getState().keep(hand[0])
    await table.images(150, 1 / 60)
    const gardee = carte(hand[0])
    const pose = cardPose(hand[0], useGame.getState().hand.map((dealt) => dealt.id), useGame.getState().active)
    expect(gardee.visible).toBe(true)
    expect(gardee.position.x).toBeCloseTo(pose.x, 2)
    expect(gardee.position.z).toBeCloseTo(pose.z, 2)
    await table.demonter()
  })

  it('dessine un jeton par jeton gagné, et les nouveaux tombent sur leur pile', async () => {
    const { table, useGame, chipsOf } = await ouvrir()
    await table.images(2)
    const [disques] = lots(table.scene)
    expect(lots(table.scene)).toHaveLength(2)
    expect(disques.count).toBe(chipsOf(useGame.getState().chips).length)
    useGame.getState().award(15, 'test')
    await table.images(1)
    expect(disques.count).toBe(chipsOf(useGame.getState().chips).length)
    await table.images(120, 1 / 60)
    expect(disques.instanceColor).not.toBeNull()
    await table.demonter()
  })

  it('fait tourner la roue avec le tirage, et arrête la bille dans sa case, devant le visiteur', async () => {
    const { table, useWheel, rotorAngle, onWheel, POCKET } = await ouvrir()
    useWheel.getState().launch(sequence(0.4, 0.1))
    const { turn } = useWheel.getState()
    await table.images(30, 1 / 60)
    const rotor = nomme(table.scene, 'rotor')
    expect(rotor.rotation.y).not.toBeCloseTo(rotorAngle(turn), 1)
    await table.images(200, 1 / 60)
    expect(rotor.rotation.y).toBeCloseTo(rotorAngle(turn), 3)
    const bille = nomme(table.scene, 'bille')
    const devant = onWheel(Math.PI, POCKET)
    expect(bille.position.x).toBeCloseTo(devant.x, 3)
    expect(bille.position.z).toBeCloseTo(devant.z, 3)
    await table.demonter()
  })

  it('pendant la pause du musée, tout est déjà à sa place ; au jackpot, la lampe passe à l’or', async () => {
    const { table, useGame, useWheel, useQuality, rotorAngle } = await ouvrir()
    useQuality.setState({ paused: true })
    useGame.getState().deal(sequence(0.5))
    useWheel.getState().launch(sequence(0.7, 0.2))
    await table.images(1)
    expect(cartes(table.scene).filter((carte) => carte.visible)).toHaveLength(3)
    expect(nomme(table.scene, 'rotor').rotation.y).toBeCloseTo(rotorAngle(useWheel.getState().turn), 5)

    const lampe = table.scene.getObjectsByProperty('type', 'SpotLight')[0] as SpotLight
    const avant = lampe.intensity
    useGame.setState({ jackpot: true })
    await table.images(1)
    expect(lampe.intensity).toBeGreaterThan(avant)
    expect(lampe.color.getHexString()).toBe('ffc14d')
    await table.demonter()
  })
})
