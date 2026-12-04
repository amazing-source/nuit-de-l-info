import { Box3, Euler, Matrix4, Vector3, type Mesh, type Object3D } from 'three'

// Comment une maquette se place dans sa sphère de verre.
// Une maquette posée sur un large socle et penchée vers le visiteur descend : le bord avant du socle plonge.
// On la centre donc telle qu'on la voit (penchée, et en moyenne sur le tour qu'elle fait sur elle-même), puis on la
// ramène à la taille de la sphère, sans que rien ne touche le verre. C'est fait une fois, au chargement du modèle.

// Le rayon que la maquette peut occuper (la sphère de verre mesure 1,29 à cette échelle).
export const RAYON_UTILE = 1.22
// Les angles d'un tour, pour situer le milieu d'une maquette qui pivote.
const ANGLES = 16

export type Pose = { incline?: number; rotation?: [number, number, number]; tourne?: number }

export type Cadrage = {
  // Le centre de la boîte du modèle, tel qu'exporté : on l'amène à l'origine.
  centre: Vector3
  // Le déplacement qui met au centre de la sphère ce que l'on voit vraiment.
  decalage: [number, number, number]
  echelle: number
}

// Les sommets du modèle, centrés sur sa boîte et tournés comme le groupe `rotation`.
function sommets(scene: Object3D, centre: Vector3, rotation: [number, number, number]) {
  const tourneur = new Matrix4().makeRotationFromEuler(new Euler(...rotation))
  const points: number[] = []
  const p = new Vector3()
  scene.traverse((objet) => {
    const positions = (objet as Mesh).geometry?.getAttribute('position')
    if (!positions) return
    for (let i = 0; i < positions.count; i++) {
      p.fromBufferAttribute(positions, i).applyMatrix4(objet.matrixWorld).sub(centre).applyMatrix4(tourneur)
      points.push(p.x, p.y, p.z)
    }
  })
  return points
}

// Le milieu de la boîte des sommets tels qu'on les voit : tournés de `angle` sur l'axe de la maquette, puis penchés.
function milieuVu(points: number[], ci: number, si: number, angle: number) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] * ca + points[i + 2] * sa
    const z = -points[i] * sa + points[i + 2] * ca
    const y = points[i + 1]
    const haut = y * ci - z * si
    const profond = y * si + z * ci
    min[0] = Math.min(min[0], x)
    max[0] = Math.max(max[0], x)
    min[1] = Math.min(min[1], haut)
    max[1] = Math.max(max[1], haut)
    min[2] = Math.min(min[2], profond)
    max[2] = Math.max(max[2], profond)
  }
  return [0, 1, 2].map((k) => (min[k] + max[k]) / 2)
}

export function cadrer(scene: Object3D, { incline = 0, rotation = [0, 0, 0], tourne = 0 }: Pose = {}): Cadrage {
  const centre = new Box3().setFromObject(scene).getCenter(new Vector3())
  const points = sommets(scene, centre, rotation)
  if (points.length === 0) return { centre, decalage: [0, 0, 0], echelle: RAYON_UTILE }

  // Le milieu de ce que l'on voit, en moyenne sur un tour (une seule pose si la maquette ne pivote pas) :
  // c'est lui qui ira au centre de la sphère.
  const ci = Math.cos(incline)
  const si = Math.sin(incline)
  const angles = tourne ? Array.from({ length: ANGLES }, (_, i) => (i / ANGLES) * Math.PI * 2) : [0]
  const milieu = [0, 0, 0]
  for (const angle of angles) {
    const vu = milieuVu(points, ci, si, angle)
    for (let k = 0; k < 3; k++) milieu[k] += vu[k] / angles.length
  }

  // Le point le plus éloigné de ce milieu fixe la taille : il finit à RAYON_UTILE, contre le verre sans le toucher.
  // On le cherche dans le repère de la maquette, avant qu'elle ne penche (le milieu y est ramené).
  // Une maquette qui pivote fait décrire à chaque sommet un cercle autour de son axe : le point du cercle le plus
  // éloigné du milieu se calcule directement, sur le tour entier.
  const mx = milieu[0]
  const my = milieu[1] * ci + milieu[2] * si
  const mz = -milieu[1] * si + milieu[2] * ci
  const horsAxe = Math.hypot(mx, mz)
  let rayon = 0
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i], points[i + 1], points[i + 2]]
    const distance = tourne
      ? x * x + y * y + z * z + mx * mx + my * my + mz * mz - 2 * (y * my - Math.hypot(x, z) * horsAxe)
      : (x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2
    rayon = Math.max(rayon, distance)
  }
  const echelle = RAYON_UTILE / Math.sqrt(rayon || 1)
  return { centre, decalage: [-milieu[0] * echelle, -milieu[1] * echelle, -milieu[2] * echelle], echelle }
}
