import { useQuality } from '../../lib/quality'
import { gesteFait } from '../musee/sfx'
import { useVisit } from '../musee/state'

// Les sons de la salle des jeux, dans la langue du musée : des notes de verre synthétisées, aucun fichier.
// La roulette égrène la gamme des années du musée : chaque case croisée joue la note de son année.
let ctx: AudioContext | null = null

// Les règles du musée : rien avant un geste du visiteur, rien si « Son » est coupé, rien pendant la pause.
export const allowed = () => gesteFait() && useVisit.getState().son && !useQuality.getState().paused

// La note d'une année, la même que le tic du trajet : de 2006 à 2046, elle monte d'une octave et demie.
export const noteOf = (year: number) => 330 * 2 ** (((year - 2006) / 40) * 1.5)

function ping(audio: AudioContext, frequency: number, start: number, length: number, peak = 0.07) {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'sine'
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(peak, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(gain).connect(audio.destination)
  osc.start(start)
  osc.stop(start + length + 0.05)
}

// Chaque son : des notes (fréquence, départ en secondes, durée).
const SCORES = {
  // La porte : la note de 2046, puis sa quinte.
  door: [[noteOf(2046), 0, 0.9], [noteOf(2046) * 1.5, 0.12, 1.1]],
  // La donne : trois cartes posées.
  deal: [[620, 0, 0.09], [700, 0.11, 0.09], [780, 0.22, 0.09]],
  // Garder : un jeton qui tinte.
  keep: [[1568, 0, 0.12], [2093, 0.06, 0.3]],
  fold: [[294, 0, 0.18]],
  bluff: [[880, 0, 0.1], [660, 0.09, 0.1], [988, 0.2, 0.4]],
  // Le jackpot : le carillon du musée, prolongé d'une octave.
  jackpot: [[523.25, 0, 0.9], [783.99, 0.07, 0.9], [1174.66, 0.14, 0.9], [1567.98, 0.21, 1.2], [2349.32, 0.3, 1.5]],
} satisfies Record<string, number[][]>

export type Sound = keyof typeof SCORES

function audio() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function play(sound: Sound) {
  if (!allowed()) return
  try {
    const context = audio()
    for (const [frequency, start, length] of SCORES[sound]) ping(context, frequency, context.currentTime + start, length)
  } catch {
    // Pas d'audio disponible : la salle reste muette, rien d'autre ne change.
  }
}

// La roulette : un tic par case croisée, de plus en plus espacés, jusqu'à la case où la bille s'arrête.
// `years` : les années des cases croisées, dans l'ordre ; `duration` : la durée du lancer, en secondes.
export function playWheel(years: number[], duration: number) {
  if (!allowed()) return
  try {
    const context = audio()
    years.forEach((year, i) => {
      // La roue ralentit : les tics suivent une courbe qui s'étire vers la fin.
      const t = 1 - (1 - (i + 1) / years.length) ** 0.5
      ping(context, noteOf(year), context.currentTime + t * duration, 0.12, 0.05)
    })
  } catch {
    // Pas d'audio disponible.
  }
}
