import { create } from 'zustand'
import { prefersReducedMotion, useQuality } from '../../lib/quality'
import { STOPS } from '../musee/data/stops'
import { allerA } from '../musee/trajet'
import { cardById } from './cards'
import { chance } from './chance'
import { useDoor } from './entrance'
import type { CardId } from './ids'
import { playWheel } from './sound'
import { useGame } from './store'

// La roulette de l'empathie. La roue choisit une pièce du musée, le dé choisit un regard :
// pendant vingt secondes, on va voir cette pièce avec les yeux d'un autre visiteur.
// Puis Obscura demande quelle carte l'aurait aidé.

export type Condition = {
  id: 'flou' | 'gris' | 'tunnel' | 'cataracte'
  name: string
  // Ce que vit ce visiteur.
  lived: string
  // Les cartes proposées en réponse, et celles qui aident vraiment.
  choices: CardId[]
  answers: CardId[]
  why: string
}

// Une face du dé par regard : 1, 2, 3, 4.
export const CONDITIONS: Condition[] = [
  {
    id: 'flou',
    name: 'Vision floue',
    lived: 'Une basse vision, ou une forte myopie sans lunettes : les petits textes ne sont plus que des taches.',
    choices: ['cartel-geant', 'pleine-lumiere', 'audioguide', 'visite-lente'],
    answers: ['cartel-geant', 'audioguide'],
    why: 'Quand les lettres se brouillent, un texte plus grand ou lu à voix haute reste à portée.',
  },
  {
    id: 'gris',
    name: 'Vision sans couleurs',
    lived: 'Une achromatopsie : aucune couleur. Ce qu’une page dit seulement par la couleur disparaît.',
    choices: ['salle-calme', 'contraste-royal', 'temps-suspendu', 'fil-d-ariane'],
    answers: ['contraste-royal', 'fil-d-ariane'],
    why: 'Quand la couleur ne dit plus rien, il reste le contraste, et un focus dessiné par un cadre épais plutôt que par une teinte.',
  },
  {
    id: 'tunnel',
    name: 'Vision tunnel',
    lived: 'Un glaucome avancé rétrécit le champ de vision : on ne voit plus qu’au centre, comme par un tube.',
    choices: ['cartel-geant', 'audioguide', 'grandes-portes', 'temps-suspendu'],
    answers: ['audioguide', 'temps-suspendu'],
    why: 'Agrandir n’aide pas : plus c’est grand, moins il en tient dans le champ. Mieux vaut écouter, et avoir le temps de balayer la page.',
  },
  {
    id: 'cataracte',
    name: 'Cataracte',
    lived: 'Le cristallin s’opacifie : tout pâlit et se voile, les contrastes s’effacent.',
    choices: ['visite-lente', 'contraste-royal', 'cartel-geant', 'salle-calme'],
    answers: ['contraste-royal', 'cartel-geant'],
    why: 'Quand tout pâlit, il faut plus de contraste et des lettres plus grandes.',
  },
]

// Les cases de la roulette : les pièces du musée, dans l'ordre de la visite. La première, 2007, tient lieu de zéro.
export const POCKETS = STOPS.flatMap((stop, index) => (stop.kind === 'piece' ? [{ index, year: stop.piece.year, title: stop.piece.title }] : []))

export const SECONDS = 20
export const SPIN_MS = 2600
const STEP = 360 / POCKETS.length

// La roue tourne toujours dans le même sens : `turn` compte les cases passées sous la bille depuis le début.
export const angleOf = (turn: number) => -(turn + 0.5) * STEP

const round = (value: number) => Math.round(value * 100) / 100
const point = (radius: number, degrees: number) => {
  const radians = (degrees * Math.PI) / 180
  return `${round(radius * Math.sin(radians))} ${round(-radius * Math.cos(radians))}`
}

// Le tracé d'une case : une portion de couronne, entre deux rayons.
export function wedge(pocket: number, inner: number, outer: number) {
  const [from, to] = [pocket * STEP, (pocket + 1) * STEP]
  return `M${point(outer, from)}A${outer} ${outer} 0 0 1 ${point(outer, to)}L${point(inner, to)}A${inner} ${inner} 0 0 0 ${point(inner, from)}Z`
}

// Où écrire l'année d'une case, et de combien la tourner pour qu'elle regarde le centre.
export const labelOf = (pocket: number, radius: number) => {
  const degrees = (pocket + 0.5) * STEP
  const [x, y] = point(radius, degrees).split(' ')
  return { x, y, degrees: round(degrees) }
}

// Les points de chaque face du dé, sur une grille de 3 × 3 (colonne, ligne).
export const PIPS: [number, number][][] = [
  [[1, 1]],
  [[0, 0], [2, 2]],
  [[0, 0], [1, 1], [2, 2]],
  [[0, 0], [2, 0], [0, 2], [2, 2]],
]

// Pas d'animation pendant la pause du musée, ni si la personne en demande moins : la bille est déjà arrivée.
export const still = () => useQuality.getState().paused || prefersReducedMotion

export type Stage = 'idle' | 'spinning' | 'landed' | 'living' | 'question' | 'answered'

type Wheel = {
  stage: Stage
  turn: number
  pocket: number
  condition: number
  left: number
  answer: CardId | null
  launch: (random?: () => number) => void
  land: () => void
  live: () => void
  tick: () => void
  stop: () => void
  reply: (id: CardId) => void
}

let spinning: ReturnType<typeof setTimeout> | undefined
let counting: ReturnType<typeof setInterval> | undefined

export const useWheel = create<Wheel>((set, get) => ({
  stage: 'idle',
  turn: 0,
  pocket: 0,
  condition: 0,
  left: SECONDS,
  answer: null,

  // « Rien ne va plus » : la roue part, deux tours et le chemin jusqu'à la case tirée.
  launch: (random = chance) => {
    const { stage, pocket: from, turn } = get()
    if (stage === 'spinning' || stage === 'living') return
    const pocket = Math.floor(random() * POCKETS.length)
    const condition = Math.floor(random() * CONDITIONS.length)
    const steps = 2 * POCKETS.length + ((pocket - from + POCKETS.length) % POCKETS.length)
    const duration = still() ? 0 : SPIN_MS
    set({ stage: 'spinning', pocket, condition, turn: turn + steps, answer: null, left: SECONDS })
    useGame.setState({ line: 'Rien ne va plus.' })
    playWheel(Array.from({ length: steps }, (_, i) => POCKETS[(from + i + 1) % POCKETS.length].year), duration / 1000)
    clearTimeout(spinning)
    spinning = setTimeout(get().land, duration)
  },

  land: () => {
    const { stage, pocket, condition } = get()
    if (stage !== 'spinning') return
    set({ stage: 'landed' })
    const { year, title } = POCKETS[pocket]
    useGame.setState({ line: `La bille s’arrête sur ${year}, « ${title} ». Le dé donne ${condition + 1} : ${CONDITIONS[condition].name.toLowerCase()}.` })
  },

  // Vingt secondes dans le musée : la salle se ferme, l'embarcation part vers la pièce tirée.
  live: () => {
    if (get().stage !== 'landed') return
    set({ stage: 'living', left: SECONDS })
    useDoor.setState({ open: false, busy: true })
    // Sans trajet : les vingt secondes se passent devant la pièce, pas sur les rails.
    allerA(POCKETS[get().pocket].index, true)
    clearInterval(counting)
    counting = setInterval(get().tick, 1000)
  },

  // Le temps de la roulette suit la pause du musée : en pause, il ne s'écoule pas.
  tick: () => {
    if (get().stage !== 'living' || useQuality.getState().paused) return
    const left = get().left - 1
    if (left <= 0) get().stop()
    else set({ left })
  },

  // On peut arrêter à tout moment : la salle se rouvre sur la question d'Obscura.
  stop: () => {
    if (get().stage !== 'living') return
    clearInterval(counting)
    set({ stage: 'question', left: 0 })
    useDoor.setState({ open: true, busy: false })
    useGame.setState({ line: `Vous revoilà. ${CONDITIONS[get().condition].lived} Quelle carte aurait aidé ce visiteur ?` })
  },

  reply: (id) => {
    const { stage, condition } = get()
    if (stage !== 'question') return
    const { answers, why, name } = CONDITIONS[condition]
    const right = answers.includes(id)
    set({ stage: 'answered', answer: id })
    if (right) useGame.getState().award(15, `Roulette de l’empathie : ${name.toLowerCase()}`)
    const good = answers.map((answer) => `« ${cardById(answer).name} »`).join(' ou ')
    useGame.setState({ line: right ? `Bien vu. ${why} +15 jetons.` : `Pas cette fois : ${good} aurait aidé. ${why}` })
  },
}))
