import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, type Points } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxNavigateur } from '../../../test/navigateur'

// Un faux fichier de maquette : un cube, avec une matière comme celles des modèles faits dans Blender.
function fausseMaquette() {
  const scene = new Group()
  scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#888888' })))
  return scene
}

async function charger(search = '?planche') {
  fauxNavigateur({ search })
  fauxDocument()
  // Comme useGLTF, un fichier n'est chargé qu'une fois : la même adresse rend la même scène.
  const fichiers = new Map<string, Object3D>()
  const charges = fauxDrei((fichier) => {
    if (!fichiers.has(fichier)) fichiers.set(fichier, fausseMaquette())
    return fichiers.get(fichier)!
  })
  const [{ default: Planche }, { SCULPTURES, META }, { PIECES }] = await Promise.all([import('./Planche'), import('./sculptures'), import('../data/pieces')])
  const cles = Object.keys(SCULPTURES) as (keyof typeof SCULPTURES)[]
  const souvenir = (cle: string) => PIECES.some((piece) => piece.sculpture === cle && piece.kind === 'souvenir')
  return { Planche, cles, META, souvenir, charges, fichiers }
}

// La planche est une toile 3D plein écran : on monte ce que contient la toile, sans navigateur.
async function monterLaPlanche(Planche: () => ReactElement) {
  const page = Planche() as ReactElement<{ className: string; children: ReactElement<{ children: ReactNode }> }>
  const toile = page.props.children
  const vue = await monter(<>{toile.props.children}</>)
  const vignettes = vue.scene.children.filter((objet) => (objet as Group).isGroup) as Group[]
  return { page, ...vue, vignettes }
}

const poussieres = (objet: Object3D) => {
  const trouvees: Points[] = []
  objet.traverse((enfant) => {
    if ((enfant as Points).isPoints) trouvees.push(enfant as Points)
  })
  return trouvees
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('la planche-contact des sculptures', () => {
  it('montre toutes les sculptures, rangées par six, sur une page plein écran', async () => {
    const { Planche, cles } = await charger()
    const { page, vignettes, demonter } = await monterLaPlanche(Planche)
    expect(page.props.className).toContain('fixed inset-0')
    expect(vignettes).toHaveLength(cles.length)
    const rangees = new Map<number, number>()
    for (const vignette of vignettes) rangees.set(vignette.position.y, (rangees.get(vignette.position.y) ?? 0) + 1)
    expect(rangees.size).toBe(Math.ceil(cles.length / 6))
    expect(Math.max(...rangees.values())).toBe(6)
    // La première rangée est en haut, centrée : ses vignettes vont de part et d'autre du milieu.
    const premiere = vignettes.slice(0, 6).map((vignette) => vignette.position.x)
    expect(premiere[0]).toBeCloseTo(-premiere[5])
    expect(vignettes[0].position.y).toBeGreaterThan(vignettes[6].position.y)
    await demonter()
  })

  it('charge le modèle de chaque sculpture, sauf le trou noir dessiné par un shader', async () => {
    const { Planche, cles, charges } = await charger()
    const { demonter } = await monterLaPlanche(Planche)
    const fichiers = new Set(charges)
    expect(fichiers.size).toBe(cles.length - 1)
    expect([...fichiers].every((fichier) => fichier.startsWith('/models/') && fichier.endsWith('.glb'))).toBe(true)
    await demonter()
  })

  it('montre tout net, sans poussière, quand on ne demande pas de netteté', async () => {
    const { Planche, fichiers } = await charger('?planche')
    const { scene, demonter } = await monterLaPlanche(Planche)
    expect(poussieres(scene)).toHaveLength(0)
    for (const maquette of fichiers.values()) {
      const matiere = (maquette.children[0] as Mesh).material as MeshStandardMaterial
      expect(matiere.alphaHash).toBe(false)
    }
    await demonter()
  })

  it('avec ?planche=0.4, montre les souvenirs à 40 % de netteté, avec leur poussière, et les archives nettes', async () => {
    const { Planche, cles, souvenir } = await charger('?planche=0.4')
    const { vignettes, images, demonter } = await monterLaPlanche(Planche)
    await images(1)
    vignettes.forEach((vignette, i) => {
      expect(poussieres(vignette).length, cles[i]).toBe(souvenir(cles[i]) ? 1 : 0)
    })
    expect(cles.filter(souvenir).length).toBeGreaterThan(0)
    // Une maquette de souvenir se troue grain par grain ; elle reste entière tant que la netteté dépasse 62 %.
    // Dans une vignette, la seule matière éclairée est celle du fichier de la maquette.
    const matiereDe = (cle: string) => {
      let trouvee: MeshStandardMaterial | undefined
      vignettes[cles.indexOf(cle as (typeof cles)[number])].traverse((objet) => {
        const matiere = (objet as Mesh).material as MeshStandardMaterial | undefined
        if (matiere?.isMeshStandardMaterial) trouvee = matiere
      })
      return trouvee
    }
    const unSouvenir = cles.find((cle) => souvenir(cle) && cle !== 'trouNoir')!
    const uneArchive = cles.find((cle) => !souvenir(cle) && cle !== 'trouNoir')!
    expect(matiereDe(unSouvenir)?.alphaHash).toBe(true)
    expect(matiereDe(unSouvenir)?.opacity).toBeCloseTo(0.4 / 0.62, 3)
    expect(matiereDe(uneArchive)?.alphaHash).toBe(false)
    expect(matiereDe(uneArchive)?.opacity).toBe(1)
    await demonter()
  })

  it('fait tourner les sculptures qui tournent, et elles seules', async () => {
    const { Planche, cles, META } = await charger()
    const { vignettes, images, demonter } = await monterLaPlanche(Planche)
    await images(30)
    vignettes.forEach((vignette, i) => {
      const tourne = vignette.children[0].rotation.y
      if (META[cles[i]].spin) expect(tourne, cles[i]).toBeGreaterThan(0.1)
      else expect(tourne, cles[i]).toBe(0)
    })
    expect(cles.some((cle) => META[cle].spin)).toBe(true)
    await demonter()
  })
})
