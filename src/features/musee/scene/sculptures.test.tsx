import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion, type ShaderMaterial } from 'three'
import { fauxDocument, fauxDrei, monter } from '../../../test/fibre'
import { fauxNavigateur } from '../../../test/navigateur'

async function charger() {
  fauxNavigateur()
  fauxDocument()
  const charges = fauxDrei(() => {
    const modele = new Group()
    modele.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
    return modele
  })
  const [{ SCULPTURES, META }, { PIECES }] = await Promise.all([import('./sculptures'), import('../data/pieces')])
  const matieres = () => ({ body: new MeshStandardMaterial(), accent: new MeshStandardMaterial() })
  return { SCULPTURES, META, PIECES, charges, matieres }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@react-three/drei')
})

describe('les sculptures des pièces', () => {
  it('donne à chaque pièce une sculpture et son réglage', async () => {
    const { SCULPTURES, META, PIECES } = await charger()
    for (const piece of PIECES) {
      expect(SCULPTURES[piece.sculpture], piece.id).toBeDefined()
      expect(META[piece.sculpture], piece.id).toBeDefined()
    }
    expect(Object.keys(META).sort()).toEqual(Object.keys(SCULPTURES).sort())
  })

  it('charge pour chaque maquette un fichier qui existe dans public/models, et la dit lourde', async () => {
    const { SCULPTURES, META, charges, matieres } = await charger()
    const cles = (Object.keys(SCULPTURES) as (keyof typeof SCULPTURES)[]).filter((cle) => cle !== 'trouNoir')
    const { body, accent } = matieres()
    const { demonter } = await monter(
      <>
        {cles.map((cle) => {
          const Sculpture = SCULPTURES[cle]
          return <Sculpture key={cle} body={body} accent={accent} live={{ current: true }} fade={{ current: 1 }} />
        })}
      </>,
    )
    expect(new Set(charges).size).toBe(cles.length)
    for (const fichier of charges) expect(existsSync(`public${fichier}`), fichier).toBe(true)
    // Un fichier à télécharger ne se charge qu'à l'approche de la pièce.
    for (const cle of cles) expect(META[cle].lourd, cle).toBe(true)
    await demonter()
  })

  it('dessine le trou noir sans fichier : une ombre et un anneau tourné vers la caméra', async () => {
    const { SCULPTURES, META, charges, matieres } = await charger()
    const TrouNoir = SCULPTURES.trouNoir
    const live = { current: true }
    const fade = { current: 0.4 }
    const { body, accent } = matieres()
    const { scene, etat, demonter, images } = await monter(
      <group rotation-y={1}>
        <TrouNoir body={body} accent={accent} live={live} fade={fade} />
      </group>,
    )
    expect(charges).toHaveLength(0)
    expect(META.trouNoir.lourd).toBeFalsy()
    const face = scene.children[0].children[0] as Group
    const anneau = face.children.find((objet) => ((objet as Mesh).material as ShaderMaterial).isShaderMaterial) as Mesh & { material: ShaderMaterial }
    const camera = etat().camera
    camera.quaternion.setFromEuler(new Euler(0.3, 0.8, 0))
    await images(30)
    // Même si la vitrine est tournée, l'anneau fait face à la caméra.
    expect(face.getWorldQuaternion(new Quaternion()).angleTo(camera.quaternion)).toBeLessThan(1e-4)
    expect(anneau.material.uniforms.uFade.value).toBe(0.4)
    const temps = anneau.material.uniforms.uTime.value
    expect(temps).toBeGreaterThan(0)
    // Loin ou en pause, l'anneau ne tourbillonne plus.
    live.current = false
    await images(30)
    expect(anneau.material.uniforms.uTime.value).toBe(temps)
    await demonter()
  })
})
