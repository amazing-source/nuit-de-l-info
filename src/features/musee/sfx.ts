// Les sons du musée. Les bruitages sont synthétisés ici, sans aucun fichier :
// - le carillon d'un souvenir ancré ;
// - le roulement de l'embarcation, un souffle grave qui suit sa vitesse ;
// - le souffle du départ, quand elle prend de la vitesse ;
// - un « tic » à chaque année traversée, de plus en plus aigu vers 2046.
// La musique, elle, est un fichier : « Weltraum », de Träne (2005), versé au domaine public (CC0)
// et pris sur archive.org/details/trane-space-ambient.
// Rien ne joue avant un geste du visiteur, et tout s'arrête avec le réglage « Son » ou le bouton « Pause ».
let ctx: AudioContext | null = null

function contexte() {
  ctx ??= new AudioContext()
  // Un navigateur garde l'audio en sommeil tant que le visiteur n'a rien fait sur la page.
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function chime() {
  try {
    const audio = contexte()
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

type Roulement = { volume: GainNode; filtre: BiquadFilterNode; tampon: AudioBuffer }
let roulement: Roulement | null = null
let anneeEntendue: number | null = null
let lancee = false

// Deux secondes de bruit brun en boucle : chaque échantillon dérive doucement du précédent.
// Un générateur à graine fixe suffit ici, on ne cherche pas du vrai hasard.
function demarrerRoulement(audio: AudioContext): Roulement {
  const tampon = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
  const donnees = tampon.getChannelData(0)
  let graine = 2026
  let dernier = 0
  for (let i = 0; i < donnees.length; i++) {
    graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0
    dernier = (dernier + 0.02 * ((graine / 4294967296) * 2 - 1)) / 1.02
    donnees[i] = dernier * 3.5
  }
  const source = audio.createBufferSource()
  source.buffer = tampon
  source.loop = true
  const filtre = audio.createBiquadFilter()
  filtre.type = 'lowpass'
  filtre.frequency.value = 110
  const volume = audio.createGain()
  volume.gain.value = 0
  source.connect(filtre).connect(volume).connect(audio.destination)
  source.start()
  return { volume, filtre, tampon }
}

// Le souffle du départ : le même bruit, passé dans un filtre qui monte du grave à l'aigu en une seconde et demie.
function souffle(audio: AudioContext, tampon: AudioBuffer) {
  const now = audio.currentTime
  const source = audio.createBufferSource()
  source.buffer = tampon
  const filtre = audio.createBiquadFilter()
  filtre.type = 'bandpass'
  filtre.frequency.setValueAtTime(220, now)
  filtre.frequency.exponentialRampToValueAtTime(2600, now + 1.3)
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.5, now + 0.5)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6)
  source.connect(filtre).connect(gain).connect(audio.destination)
  source.start(now)
  source.stop(now + 1.7)
}

// Une note brève. De 2006 à 2046, elle monte d'une octave et demie.
function tic(audio: AudioContext, annee: number) {
  const now = audio.currentTime
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'sine'
  osc.frequency.value = 330 * 2 ** (((annee - 2006) / 40) * 1.5)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.045, now + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(now + 0.25)
}

// Appelée à chaque image pendant la visite. `vitesse` en mètres par seconde, `annee` là où se trouve l'embarcation.
// `actif` : le son est permis (réglage « Son » activé, pas de pause).
export function sonDuTrajet(vitesse: number, annee: number, actif: boolean) {
  const roule = actif && vitesse > 0.5
  const traversee = Math.round(annee)
  const nouvelleAnnee = traversee !== anneeEntendue
  anneeEntendue = traversee
  // Tant que rien n'a encore roulé, on ne crée pas de contexte audio.
  if (!ctx && !roule) return
  try {
    const audio = contexte()
    roulement ??= demarrerRoulement(audio)
    const allure = roule ? Math.min(1, vitesse / 30) : 0
    roulement.volume.gain.setTargetAtTime(0.16 * Math.sqrt(allure), audio.currentTime, 0.15)
    roulement.filtre.frequency.setTargetAtTime(110 + 900 * allure, audio.currentTime, 0.2)
    if (roule && nouvelleAnnee) tic(audio, traversee)
    // Un souffle chaque fois que l'embarcation passe en grande vitesse, pas pendant qu'elle y reste.
    if (roule && vitesse > 9 && !lancee) souffle(audio, roulement.tampon)
    lancee = roule && vitesse > 5 && (lancee || vitesse > 9)
  } catch {
    // Pas d'audio disponible : la visite continue en silence.
  }
}

// La musique n'a le droit de jouer que si le visiteur a déjà fait un geste (un navigateur la refuse avant),
// s'il n'a pas coupé le son, s'il n'a pas mis la visite en pause, et si l'onglet est à l'écran.
// Sur téléphone, le bouton « Pause » est le moyen le plus direct de la faire taire.
export function musiquePermise({ geste, son, pause, cache }: { geste: boolean; son: boolean; pause: boolean; cache: boolean }) {
  return geste && son && !pause && !cache
}

let piste: HTMLAudioElement | null = null
let fondu: ReturnType<typeof setInterval> | undefined
const VOLUME = 0.22

// La musique d'ambiance, en boucle. Elle monte doucement en quelques secondes.
// `active` à false la met en pause ; elle reprendra là où elle s'était arrêtée.
export function musique(active: boolean) {
  try {
    if (!active) {
      clearInterval(fondu)
      piste?.pause()
      return
    }
    if (!piste) {
      piste = new Audio(`${import.meta.env.BASE_URL}audio/weltraum.mp3`)
      piste.loop = true
      piste.volume = 0
    }
    if (!piste.paused) return
    const lecture = piste
    // Le navigateur refuse tant que le visiteur n'a rien fait sur la page : on réessaiera au prochain geste.
    void lecture.play().then(
      () => {
        clearInterval(fondu)
        fondu = setInterval(() => {
          lecture.volume = Math.min(VOLUME, lecture.volume + 0.011)
          if (lecture.volume >= VOLUME) clearInterval(fondu)
        }, 120)
      },
      () => {},
    )
  } catch {
    // Pas d'audio disponible : la visite continue en silence.
  }
}
