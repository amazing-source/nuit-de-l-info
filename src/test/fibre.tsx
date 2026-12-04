import type { ReactNode } from 'react'
import type { Object3D } from 'three'
import { vi } from 'vitest'

// Monter une scène 3D dans un test, sans carte graphique ni navigateur.
// On utilise le vrai React Three Fiber (les objets three.js sont réellement créés, les effets et les
// fonctions d'image tournent), avec un faux moteur de rendu qui ne dessine rien et une fausse toile.
// À appeler après fauxNavigateur() : les modules du site lisent le navigateur à leur chargement.

// Un faux contexte de dessin 2D : il note ce qu'on lui demande (les textes écrits, les couleurs posées).
export type Dessin = { textes: string[]; arrets: [number, string][]; rectangles: number }

export function fauxDocument() {
  const dessin: Dessin = { textes: [], arrets: [], rectangles: 0 }
  const degrade = { addColorStop: (ou: number, couleur: string) => dessin.arrets.push([ou, couleur]) }
  const contexte = {
    createRadialGradient: () => degrade,
    createLinearGradient: () => degrade,
    fillRect: () => dessin.rectangles++,
    strokeRect: () => dessin.rectangles++,
    fillText: (texte: string) => dessin.textes.push(texte),
  }
  vi.stubGlobal('document', {
    hidden: false,
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => contexte }),
    createElementNS: () => ({ style: {} }),
    addEventListener() {},
    removeEventListener() {},
  })
  return dessin
}

// Un faux drei : `charger(fichier)` joue le rôle du chargement d'un modèle .glb et rend sa scène three.js
// (ou lève une erreur, comme un fichier absent). Les autres composants de drei ne dessinent rien.
export function fauxDrei(charger: (fichier: string) => Object3D) {
  const charges: string[] = []
  // setDecoderPath et preload : appelés au chargement de certains modules (Maquette.tsx), ils ne font rien ici.
  const useGLTF = Object.assign(
    (fichier: string) => {
      charges.push(fichier)
      return { scene: charger(fichier) }
    },
    { setDecoderPath() {}, preload() {} },
  )
  vi.doMock('@react-three/drei', () => ({
    useGLTF,
    Environment: () => null,
    Lightformer: () => null,
    PerformanceMonitor: ({ children }: { children?: ReactNode }) => children ?? null,
    StatsGl: () => null,
    RoundedBox: ({ children, args: _args, radius: _radius, smoothness: _smoothness, ...reste }: Record<string, unknown> & { children?: ReactNode }) => (
      <mesh {...reste}>
        <boxGeometry />
        {children}
      </mesh>
    ),
  }))
  return charges
}

function fauxRendu() {
  return {
    // Comme le vrai moteur de rendu : avant de dessiner, il met à jour la place de chaque objet et de la caméra.
    render: vi.fn((scene: Object3D, camera: Object3D) => {
      scene.updateMatrixWorld()
      if (!camera.parent) camera.updateMatrixWorld()
    }),
    setPixelRatio() {},
    setSize() {},
    setClearColor() {},
    dispose() {},
    domElement: {},
    shadowMap: { enabled: false, type: 0, needsUpdate: false },
    xr: { enabled: false, isPresenting: false, addEventListener() {}, removeEventListener() {}, setAnimationLoop() {} },
    capabilities: { getMaxAnisotropy: () => 1 },
    info: { render: { calls: 0, triangles: 0 } },
    outputColorSpace: 'srgb',
    toneMapping: 0,
  }
}

export async function monter(scene: ReactNode) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const [{ act, advance, createRoot, extend }, THREE] = await Promise.all([import('@react-three/fiber'), import('three')])
  // <Canvas> le fait d'habitude : dire à React Three Fiber quels objets three.js existent (<mesh>, <group>…).
  extend(THREE as never)
  const toile = { style: {}, addEventListener() {}, removeEventListener() {} }
  const racine = createRoot(toile as never)
  await racine.configure({ gl: fauxRendu() as never, frameloop: 'never', dpr: 1, size: { width: 1280, height: 720, top: 0, left: 0 } })
  const magasin = await act(async () => racine.render(scene))
  let heure = 0
  return {
    etat: () => magasin.getState(),
    scene: magasin.getState().scene,
    // Fait passer `n` images de `dt` secondes : les fonctions useFrame de la scène tournent.
    async images(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        heure += dt
        await act(async () => {
          advance(heure)
        })
      }
    },
    demonter: () => act(async () => racine.unmount()),
  }
}
