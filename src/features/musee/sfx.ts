// Un seul son, synthétisé (aucun fichier) : le carillon d'un souvenir ancré.
// Il ne joue que sur un clic de l'utilisateur, et dure moins d'une seconde.
let ctx: AudioContext | null = null

export function chime() {
  try {
    ctx ??= new AudioContext()
    const audio = ctx
    const now = audio.currentTime
    ;[523.25, 783.99, 1174.66].forEach((frequency, i) => {
      const start = now + i * 0.07
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(0.09, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
      osc.connect(gain).connect(audio.destination)
      osc.start(start)
      osc.stop(start + 1)
    })
  } catch {
    // Pas d'audio disponible : le musée reste muet, rien d'autre ne change.
  }
}
