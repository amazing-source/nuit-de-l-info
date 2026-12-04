import { describe, expect, it } from 'vitest'
import { fauxNavigateur } from '../../../test/navigateur'

// Où se tient chaque chose sur la table d'Obscura : les cartes, les jetons, la roue et la caméra.

async function load() {
  fauxNavigateur()
  const [layout, { POCKETS }] = await Promise.all([import('./layout'), import('../roulette')])
  return { ...layout, POCKETS }
}

// Un angle ramené entre 0 et 2π.
const turnOf = (angle: number) => ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)

describe('les cartes sur la table', () => {
  it('pose la donne au centre, le jeu du visiteur en éventail à gauche, le reste dans le sabot', async () => {
    const { cardPose, FELT, SHOE } = await load()
    const hand = ['audioguide', 'salle-calme', 'cartel-geant'] as const
    const dealt = hand.map((id) => cardPose(id, hand, []))
    expect(dealt.map((pose) => pose.x)).toEqual([-0.62, -0.36, expect.closeTo(-0.1, 6)])
    expect(dealt.every((pose) => pose.up && pose.shown && pose.y > FELT)).toBe(true)

    const kept = cardPose('fil-d-ariane', hand, ['visite-lente', 'fil-d-ariane'])
    expect(kept).toMatchObject({ up: true, shown: true })
    expect(kept.x).toBeLessThan(dealt[0].x)
    // Chaque carte gardée se pose un peu plus haut que la précédente : l'éventail ne clignote pas.
    expect(kept.y).toBeGreaterThan(cardPose('visite-lente', hand, ['visite-lente', 'fil-d-ariane']).y)

    const away = cardPose('grandes-portes', hand, [])
    expect(away).toMatchObject({ up: false, shown: false, yaw: SHOE.yaw })
    expect(away.x).toBeCloseTo(SHOE.x + 0.06)
  })

  it('penche chaque carte un peu, toujours de la même façon', async () => {
    const { tilt } = await load()
    expect(tilt('audioguide')).toBe(tilt('audioguide'))
    const all = (['cartel-geant', 'lecture-facile', 'audioguide', 'salle-calme'] as const).map(tilt)
    expect(new Set(all).size).toBeGreaterThan(1)
    expect(all.every((angle) => Math.abs(angle) <= 0.072)).toBe(true)
  })
})

describe('les jetons', () => {
  it('un jeton par jeton gagné, en piles de douze, de couleurs alternées, jusqu’à 96', async () => {
    const { chipsOf, CHIP, FELT, PILE_COLORS } = await load()
    expect(chipsOf(0)).toEqual([])
    expect(chipsOf(-4)).toEqual([])
    const twenty = chipsOf(20.7)
    expect(twenty).toHaveLength(20)
    expect(twenty[0]).toMatchObject({ y: FELT, color: PILE_COLORS[0] })
    expect(twenty[11].y).toBeCloseTo(FELT + 11 * CHIP.height)
    // Le treizième commence une deuxième pile, d'une autre couleur, au sol.
    expect(twenty[12]).toMatchObject({ y: FELT, color: PILE_COLORS[1] })
    expect(twenty[12].z).not.toBe(twenty[0].z)
    expect(chipsOf(500)).toHaveLength(CHIP.max)
  })
})

describe('la roulette', () => {
  it('arrête le rotor pour que la case tirée soit devant le visiteur, la bille dedans', async () => {
    const { wheelPose, rotorAngle, POCKET, TRACK, POCKETS } = await load()
    const step = (2 * Math.PI) / POCKETS.length
    // La case 5 du rotor, une fois tourné de rotorAngle(5), est à l'angle π : devant.
    expect(turnOf(5.5 * step - rotorAngle(5))).toBeCloseTo(Math.PI)

    const from = 3
    const to = 3 + 2 * POCKETS.length + 7
    const start = wheelPose(0, from, to)
    expect(start.rotor).toBeCloseTo(rotorAngle(from))
    expect(start.radius).toBe(TRACK)
    expect(start.lift).toBe(0)

    const end = wheelPose(1, from, to)
    expect(end.rotor).toBeCloseTo(rotorAngle(to))
    expect(turnOf(end.ball)).toBeCloseTo(Math.PI)
    expect(end.radius).toBeCloseTo(POCKET)
    expect(end.lift).toBe(0)
    // Au-delà de la fin, rien ne bouge plus.
    expect(wheelPose(3, from, to)).toEqual(end)

    // Pendant la chute, la bille quitte la piste et rebondit.
    const falling = wheelPose(0.7, from, to)
    expect(falling.radius).toBeLessThan(TRACK)
    expect(falling.radius).toBeGreaterThan(POCKET)
    expect(falling.lift).toBeGreaterThan(0)
  })

  it('place un point de la roue autour de son centre', async () => {
    const { onWheel, WHEEL } = await load()
    const front = onWheel(Math.PI, 0.3)
    expect(front.x).toBeCloseTo(WHEEL.x)
    expect(front.z).toBeCloseTo(WHEEL.z + 0.3)
    expect(onWheel(0, 0.3).z).toBeCloseTo(WHEEL.z - 0.3)
  })
})

describe('la caméra', () => {
  it('voit la table de plus haut et plus large sur un téléphone que sur un écran large', async () => {
    const { framing } = await load()
    const phone = framing(390 / 844)
    const wide = framing(1440 / 900)
    expect(phone.fov).toBeGreaterThan(wide.fov)
    expect(phone.position[1]).toBeGreaterThan(wide.position[1])
    // Au-delà des deux extrêmes, le cadrage ne change plus.
    expect(framing(0.2)).toEqual(framing(0.5))
    expect(framing(3)).toEqual(framing(1.6))
  })
})
