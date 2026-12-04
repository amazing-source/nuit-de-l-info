import { prng } from '../musee/hasard'
import { gesteFait } from '../musee/sfx'
import { useVisit } from '../musee/state'
import { note } from './score'

// Les sons du casse-site, synthétisés comme ceux du musée : aucun fichier.
// Chaque événement superpose jusqu'à trois couches (une note, un craquement, un coup sourd),
// et la note d'une brique cassée grimpe avec la série en cours.
// Rien ne joue avant un geste du visiteur, ni quand le réglage « Son » du musée est coupé.
let ctx: AudioContext | null = null
let bruit: AudioBuffer | null = null

const permis = () => gesteFait() && useVisit.getState().son

function jouer(partition: (audio: AudioContext) => void) {
  if (!permis()) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    partition(ctx)
  } catch {
    // Pas d'audio disponible : le jeu reste muet, rien d'autre ne change.
  }
}

// Une note brève : une forme d'onde, une fréquence qui peut glisser vers une autre, une enveloppe courte.
function ton(audio: AudioContext, type: OscillatorType, de: number, vers: number, duree: number, volume: number, retard = 0) {
  const debut = audio.currentTime + retard
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(de, debut)
  if (vers !== de) osc.frequency.exponentialRampToValueAtTime(vers, debut + duree)
  gain.gain.setValueAtTime(0.0001, debut)
  gain.gain.linearRampToValueAtTime(volume, debut + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree)
  osc.connect(gain).connect(audio.destination)
  osc.start(debut)
  osc.stop(debut + duree + 0.02)
}

// Un souffle de bruit filtré : le craquement d'une brique, le fracas d'un effondrement.
// Le bruit vient du générateur à graine du musée : on ne cherche pas du vrai hasard.
function souffle(audio: AudioContext, duree: number, frequence: number, volume: number, type: BiquadFilterType = 'highpass') {
  if (!bruit) {
    bruit = audio.createBuffer(1, Math.floor(audio.sampleRate / 2), audio.sampleRate)
    const donnees = bruit.getChannelData(0)
    const hasard = prng(4046)
    for (let i = 0; i < donnees.length; i++) donnees[i] = hasard() * 2 - 1
  }
  const debut = audio.currentTime
  const source = audio.createBufferSource()
  source.buffer = bruit
  const filtre = audio.createBiquadFilter()
  filtre.type = type
  filtre.frequency.value = frequence
  const gain = audio.createGain()
  gain.gain.setValueAtTime(volume, debut)
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree)
  source.connect(filtre).connect(gain).connect(audio.destination)
  source.start(debut)
  source.stop(debut + duree + 0.02)
}

const accord = (audio: AudioContext, notes: number[], duree: number, volume: number, ecart: number) =>
  notes.forEach((frequence, i) => ton(audio, 'triangle', frequence, frequence, duree, volume, i * ecart))

// Une brique casse : la note de la série, un craquement, et un coup sourd pour un bouton.
export const sonCasse = (serie: number, lourd: boolean) =>
  jouer((audio) => {
    ton(audio, 'triangle', note(serie), note(serie), 0.16, 0.1)
    souffle(audio, 0.05, 2400, 0.08)
    if (lourd) ton(audio, 'sine', 150, 55, 0.2, 0.2)
  })

// Une brique encaisse sans casser. La date sonne plus grave et plus fort.
export const sonFissure = (date: boolean) =>
  jouer((audio) => {
    ton(audio, 'square', date ? 110 : 190, date ? 70 : 150, 0.09, 0.045)
    souffle(audio, 0.05, 1200, 0.07, 'bandpass')
    if (date) ton(audio, 'sine', 90, 45, 0.32, 0.26)
  })

export const sonRaquette = () => jouer((audio) => ton(audio, 'sine', 240, 170, 0.08, 0.14))
export const sonMur = () => jouer((audio) => ton(audio, 'sine', 720, 720, 0.03, 0.025))
export const sonLance = () => jouer((audio) => ton(audio, 'triangle', 300, 600, 0.12, 0.08))
export const sonFilet = () => jouer((audio) => ton(audio, 'sine', 180, 340, 0.16, 0.12))
// Un mot revient : un petit souffle montant, discret, pour qu'on l'entende sans le regarder.
export const sonReforme = () => jouer((audio) => ton(audio, 'sine', 520, 820, 0.1, 0.03))
// La série retombe : deux notes qui descendent, tout bas.
export const sonRetombe = () => jouer((audio) => ton(audio, 'sine', 330, 196, 0.14, 0.04))
export const sonBonus = () => jouer((audio) => accord(audio, [523.25, 659.25, 783.99], 0.16, 0.08, 0.06))

export const sonPerdue = () =>
  jouer((audio) => {
    ton(audio, 'sawtooth', 220, 70, 0.4, 0.06)
    souffle(audio, 0.25, 300, 0.12, 'lowpass')
  })

// La date cède : un coup très grave, une plainte qui descend, un fracas.
export const sonEffondrement = () =>
  jouer((audio) => {
    ton(audio, 'sine', 120, 32, 0.9, 0.3)
    ton(audio, 'sawtooth', 440, 60, 0.7, 0.05)
    souffle(audio, 0.5, 500, 0.2, 'lowpass')
  })

// La page se reconstruit : une note par poignée de briques reposées, de plus en plus haute.
export const sonPose = (rang: number) => jouer((audio) => ton(audio, 'sine', note(rang + 1), note(rang + 1), 0.07, 0.035))

export const sonFin = (gagne: boolean) => jouer((audio) => accord(audio, gagne ? [523.25, 783.99, 1174.66] : [392, 311.13], 0.8, 0.08, 0.09))
