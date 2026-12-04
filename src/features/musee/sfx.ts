// Les sons du musée. Les bruitages sont synthétisés ici, sans aucun fichier :
// - le carillon d'un souvenir ancré ;
// - le roulement de l'embarcation, un souffle grave qui suit sa vitesse ;
// - le souffle du départ, quand elle prend de la vitesse ;
// - un « tic » à chaque année traversée, de plus en plus aigu vers 2046 ;
// - l'arrivée devant une pièce : les freins qui relâchent, puis la note de verre de cette pièce ;
// - l'examen d'une pièce : la vitrine qui s'ouvre, une note de verre propre à l'année, une note pincée par fait.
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

// Le premier geste du visiteur (un clic, une touche) : avant lui, un navigateur refuse tout son.
// La page et l'écran de chargement le notent ici, pour que l'intro sache qu'elle a le droit de sonner dès sa première image.
let geste = false
export const noterGeste = () => {
  geste = true
}
export const gesteFait = () => geste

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

// --- Les sons de l'examen d'une pièce. Chaque pièce a sa note : plus l'année est tardive, plus elle est aiguë,
// comme le tic des années pendant le trajet. On entend donc où l'on est dans le temps.
const noteDe = (annee: number) => 330 * 2 ** (((annee - 2006) / 40) * 1.5)

// Une seconde de souffle blanc, fabriquée une fois (graine fixe : on ne cherche pas du vrai hasard).
let souffleBlanc: AudioBuffer | null = null
function bruit(audio: AudioContext) {
  if (souffleBlanc) return souffleBlanc
  souffleBlanc = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
  const donnees = souffleBlanc.getChannelData(0)
  let graine = 2046
  for (let i = 0; i < donnees.length; i++) {
    graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0
    donnees[i] = (graine / 4294967296) * 2 - 1
  }
  return souffleBlanc
}

// Une note de verre : trois partiels qui ne sont pas des multiples exacts, comme une cloche ou un verre qu'on effleure.
function verre(audio: AudioContext, frequence: number, debut: number, duree: number, force: number, vers: AudioNode = audio.destination) {
  ;[1, 2.76, 5.4].forEach((partiel, i) => {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequence * partiel
    gain.gain.setValueAtTime(0.0001, debut)
    gain.gain.linearRampToValueAtTime(force / (1 + i * 1.6), debut + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree / (1 + i * 0.7))
    osc.connect(gain).connect(vers)
    osc.start(debut)
    osc.stop(debut + duree)
  })
}

// Un souffle filtré dont la hauteur glisse : la vitrine qui s'ouvre (vers l'aigu) ou se referme (vers le grave).
function glisse(audio: AudioContext, de: number, vers: number, debut: number, duree: number, force: number, sortie: AudioNode = audio.destination) {
  const source = audio.createBufferSource()
  source.buffer = bruit(audio)
  const filtre = audio.createBiquadFilter()
  filtre.type = 'bandpass'
  filtre.frequency.setValueAtTime(de, debut)
  filtre.frequency.exponentialRampToValueAtTime(vers, debut + duree)
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, debut)
  gain.gain.linearRampToValueAtTime(force, debut + duree * 0.35)
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree)
  source.connect(filtre).connect(gain).connect(sortie)
  source.start(debut)
  source.stop(debut + duree + 0.05)
}

// Quand on s'approche d'une pièce : un coup sourd (le socle), le souffle de la vitrine, puis la note de verre de la pièce.
// Quand on revient à bord : la même chose à l'envers, en plus court.
export function sonExamen(ouvre: boolean, annee: number) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const note = noteDe(annee)
    if (ouvre) {
      const coup = audio.createOscillator()
      const gain = audio.createGain()
      coup.type = 'sine'
      coup.frequency.setValueAtTime(120, now)
      coup.frequency.exponentialRampToValueAtTime(58, now + 0.2)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
      coup.connect(gain).connect(audio.destination)
      coup.start(now)
      coup.stop(now + 0.35)
      glisse(audio, 500, 2600, now + 0.03, 0.7, 0.07)
      verre(audio, note * 2, now + 0.28, 2.2, 0.06)
      verre(audio, note * 3, now + 0.46, 1.8, 0.035)
    } else {
      verre(audio, note * 3, now, 0.7, 0.035)
      verre(audio, note * 2, now + 0.12, 0.9, 0.04)
      glisse(audio, 2200, 380, now, 0.45, 0.05)
    }
  } catch {
    // Pas d'audio disponible : l'examen reste muet.
  }
}

// L'arrivée en station : les freins qui relâchent (un souffle bref qui descend), puis la note de verre de la pièce,
// toute seule et très douce. On sait qu'on est arrivé sans regarder.
export function sonArrivee(annee: number) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    glisse(audio, 1400, 260, now, 0.5, 0.045)
    verre(audio, noteDe(annee) * 2, now + 0.32, 1.6, 0.03)
  } catch {
    // Pas d'audio disponible.
  }
}

// Chaque fait qui apparaît autour de la pièce a sa petite note pincée : elles montent une gamme à cinq notes,
// si bien que quatre faits font une courte mélodie, différente pour chaque année.
const GAMME = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]
export function sonFait(rang: number, annee: number) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'triangle'
    osc.frequency.value = noteDe(annee) * 2 * GAMME[rang % GAMME.length]
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.07, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.45)
    glisse(audio, 3200, 5200, now, 0.06, 0.02)
  } catch {
    // Pas d'audio disponible.
  }
}

// --- L'écran de chargement : des sons de vieille console, en ondes carrées.

// Une note carrée brève.
function carre(audio: AudioContext, frequence: number, debut: number, duree: number, force: number) {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'square'
  osc.frequency.value = frequence
  gain.gain.setValueAtTime(0.0001, debut)
  gain.gain.linearRampToValueAtTime(force, debut + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree)
  osc.connect(gain).connect(audio.destination)
  osc.start(debut)
  osc.stop(debut + duree + 0.02)
}

// Un bloc de la barre qui s'allume : un bip très court. D'un bout à l'autre de la barre, les bips montent
// une gamme à cinq notes sur trois octaves : on entend le chargement avancer.
const PENTATONIQUE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]
export function sonBloc(rang: number, nombre: number) {
  try {
    const audio = contexte()
    const marche = Math.min(14, Math.max(0, Math.floor(((rang - 1) / Math.max(1, nombre)) * 15)))
    carre(audio, 196 * 2 ** Math.floor(marche / 5) * PENTATONIQUE[marche % 5], audio.currentTime, 0.05, 0.016)
  } catch {
    // Pas d'audio disponible.
  }
}

// Tout est chargé : quatre notes carrées qui montent, comme une partie sauvegardée.
export function sonPret() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    ;[523.25, 659.25, 783.99].forEach((note, i) => carre(audio, note, now + i * 0.08, 0.08, 0.028))
    carre(audio, 1046.5, now + 0.24, 0.32, 0.032)
  } catch {
    // Pas d'audio disponible.
  }
}

// « Entrer » : la pièce qu'on glisse dans la borne (deux notes carrées), un coup sourd, et un souffle qui monte vers l'intro.
export function sonEntrer() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    carre(audio, 987.77, now, 0.07, 0.04)
    carre(audio, 1318.51, now + 0.07, 0.36, 0.04)
    const coup = audio.createOscillator()
    const gain = audio.createGain()
    coup.type = 'sine'
    coup.frequency.setValueAtTime(160, now)
    coup.frequency.exponentialRampToValueAtTime(55, now + 0.22)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26)
    coup.connect(gain).connect(audio.destination)
    coup.start(now)
    coup.stop(now + 0.28)
    glisse(audio, 320, 4200, now + 0.05, 0.6, 0.045)
  } catch {
    // Pas d'audio disponible.
  }
}

// --- L'intro : le clavier, l'envoi de la requête, les lignes d'Obscura, les années qui défilent et la plongée dans l'écran.

// Une touche : un éclat de bruit très bref, filtré, et un petit « toc » dont la hauteur varie selon la touche.
// L'espace sonne plus grave, comme une grande touche.
export function sonTouche(caractere: string) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const code = caractere.codePointAt(0) ?? 0
    const grave = caractere === ' '
    const source = audio.createBufferSource()
    source.buffer = bruit(audio)
    const filtre = audio.createBiquadFilter()
    filtre.type = 'bandpass'
    filtre.frequency.value = grave ? 1300 : 2400 + (code % 7) * 190
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.085, now + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)
    source.connect(filtre).connect(gain).connect(audio.destination)
    source.start(now, (code % 20) * 0.02)
    source.stop(now + 0.05)
    const toc = audio.createOscillator()
    const corps = audio.createGain()
    toc.type = 'sine'
    toc.frequency.setValueAtTime(grave ? 120 : 185 + (code % 5) * 14, now)
    toc.frequency.exponentialRampToValueAtTime(grave ? 70 : 110, now + 0.04)
    corps.gain.setValueAtTime(0.0001, now)
    corps.gain.linearRampToValueAtTime(grave ? 0.07 : 0.05, now + 0.003)
    corps.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
    toc.connect(corps).connect(audio.destination)
    toc.start(now)
    toc.stop(now + 0.07)
  } catch {
    // Pas d'audio disponible.
  }
}

// L'envoi : la touche Entrée, puis une note de verre, celle de 2026.
export function sonEnvoi() {
  try {
    sonTouche('\n')
    const audio = contexte()
    verre(audio, noteDe(2026) * 2, audio.currentTime + 0.06, 1.2, 0.045)
  } catch {
    // Pas d'audio disponible.
  }
}

// Une ligne de réponse d'Obscura : un bip court et doux.
export function sonLigne() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'triangle'
    osc.frequency.value = 1320
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.035, now + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.1)
  } catch {
    // Pas d'audio disponible.
  }
}

// Une année qui défile pendant la projection : un tic très bref, à la note de cette année (comme pendant le trajet).
export function sonAnnee(annee: number) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'sine'
    osc.frequency.value = noteDe(annee) * 2
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.03, now + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.08)
  } catch {
    // Pas d'audio disponible.
  }
}

// La panne : un signal brouillé qui crache et se coupe par à-coups, et une alarme qui hésite entre deux notes.
export function sonBrouillage(duree = 1.8) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const source = audio.createBufferSource()
    source.buffer = bruit(audio)
    source.loop = true
    const filtre = audio.createBiquadFilter()
    filtre.type = 'bandpass'
    filtre.Q.value = 1.4
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    // Toutes les quelques centièmes de seconde, la bande de fréquence saute et le son se coupe ou revient.
    let graine = 2046
    for (let t = now; t < now + duree; ) {
      graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0
      const r = graine / 4294967296
      filtre.frequency.setValueAtTime(300 + r * 4000, t)
      gain.gain.setValueAtTime(r < 0.25 ? 0.0001 : 0.05 + r * 0.07, t)
      t += 0.03 + r * 0.06
    }
    gain.gain.setValueAtTime(0.0001, now + duree)
    source.connect(filtre).connect(gain).connect(audio.destination)
    source.start(now)
    source.stop(now + duree + 0.05)
    const alarme = audio.createOscillator()
    const volume = audio.createGain()
    alarme.type = 'square'
    for (let k = 0; k * 0.22 < duree; k++) alarme.frequency.setValueAtTime(k % 2 ? 660 : 880, now + k * 0.22)
    volume.gain.setValueAtTime(0.0001, now)
    volume.gain.linearRampToValueAtTime(0.025, now + 0.05)
    volume.gain.setValueAtTime(0.025, now + duree - 0.1)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duree)
    alarme.connect(volume).connect(audio.destination)
    alarme.start(now)
    alarme.stop(now + duree + 0.05)
  } catch {
    // Pas d'audio disponible.
  }
}

// Le verre qui se fend : un claquement qui descend, puis quelques éclats aigus.
export function sonFissure() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    glisse(audio, 3800, 900, now, 0.18, 0.12)
    ;[0, 0.04, 0.09, 0.15].forEach((decalage, i) => {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 2600 + i * 700
      gain.gain.setValueAtTime(0.0001, now + decalage)
      gain.gain.linearRampToValueAtTime(0.04, now + decalage + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decalage + 0.08)
      osc.connect(gain).connect(audio.destination)
      osc.start(now + decalage)
      osc.stop(now + decalage + 0.09)
    })
  } catch {
    // Pas d'audio disponible.
  }
}

// La plongée dans l'écran : un souffle qui monte de très bas à très haut, un grave qui tombe,
// puis, à l'arrivée, la note de verre de 2046.
export function sonPlongee() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    glisse(audio, 160, 5200, now, 1.4, 0.09)
    const grave = audio.createOscillator()
    const gain = audio.createGain()
    grave.type = 'sine'
    grave.frequency.setValueAtTime(95, now)
    grave.frequency.exponentialRampToValueAtTime(38, now + 1.3)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.12, now + 0.25)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4)
    grave.connect(gain).connect(audio.destination)
    grave.start(now)
    grave.stop(now + 1.45)
    verre(audio, noteDe(2046) * 2, now + 1.15, 2.6, 0.06)
    verre(audio, noteDe(2046) * 3, now + 1.3, 2.2, 0.03)
  } catch {
    // Pas d'audio disponible.
  }
}

// La porte du présent, à la fin : un souffle qui monte pendant que l'embarcation prend de la vitesse, puis les notes
// de verre redescendent de 2046 à 2026, de dix ans en dix ans, et celle de 2026 reste. On entend qu'on rentre.
export function sonRetour() {
  try {
    const audio = contexte()
    const now = audio.currentTime
    glisse(audio, 180, 4800, now, 1.5, 0.085)
    ;[2046, 2036, 2026].forEach((annee, i) => verre(audio, noteDe(annee) * 2, now + 1.25 + i * 0.22, annee === 2026 ? 3.2 : 0.9, annee === 2026 ? 0.06 : 0.04))
    verre(audio, noteDe(2026), now + 1.69, 3.4, 0.035)
  } catch {
    // Pas d'audio disponible.
  }
}

// L'écran d'Obscura s'allume : un clac, un grave qui monte et se pose, et un sifflement très fin qui s'éteint.
function sonAllumage(audio: AudioContext, now: number) {
  glisse(audio, 2600, 700, now, 0.06, 0.07)
  const grave = audio.createOscillator()
  const gain = audio.createGain()
  grave.type = 'sine'
  grave.frequency.setValueAtTime(48, now)
  grave.frequency.exponentialRampToValueAtTime(110, now + 0.5)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.07, now + 0.12)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
  grave.connect(gain).connect(audio.destination)
  grave.start(now)
  grave.stop(now + 0.95)
  verre(audio, 6200, now + 0.05, 0.7, 0.006)
}

// Le début de l'intro : l'écran s'allume, puis un fond sonore très bas tient toute la scène, le ronflement
// d'un vieil écran (deux graves presque à l'unisson, qui battent lentement) et le souffle d'un ventilateur.
// `permis` à false ne joue rien. Renvoie de quoi éteindre le fond en fondu, au moment de la plongée.
export function ouvertureIntro(permis: boolean): () => void {
  if (!permis) return () => {}
  try {
    const audio = contexte()
    const now = audio.currentTime
    sonAllumage(audio, now)
    const sortie = audio.createGain()
    sortie.gain.setValueAtTime(0.0001, now)
    sortie.gain.linearRampToValueAtTime(1, now + 1.4)
    sortie.connect(audio.destination)
    const sources: (OscillatorNode | AudioBufferSourceNode)[] = []
    for (const [frequence, force] of [
      [110, 0.012],
      [110.7, 0.012],
      [220.4, 0.004],
    ]) {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequence
      gain.gain.value = force
      osc.connect(gain).connect(sortie)
      osc.start(now)
      sources.push(osc)
    }
    const air = audio.createBufferSource()
    air.buffer = bruit(audio)
    air.loop = true
    const filtre = audio.createBiquadFilter()
    filtre.type = 'lowpass'
    filtre.frequency.value = 480
    const souffleAir = audio.createGain()
    souffleAir.gain.value = 0.011
    air.connect(filtre).connect(souffleAir).connect(sortie)
    air.start(now)
    sources.push(air)
    let eteint = false
    return () => {
      if (eteint) return
      eteint = true
      const t = audio.currentTime
      sortie.gain.cancelScheduledValues(t)
      sortie.gain.setTargetAtTime(0.0001, t, 0.12)
      for (const source of sources) source.stop(t + 0.7)
    }
  } catch {
    return () => {}
  }
}

// Obscura réfléchit : une rafale de petits bips, comme un vieux modem (les hauteurs viennent d'une graine fixe).
export function sonCalcul(duree = 0.5) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    let graine = 1986
    // Un bip toutes les 42 ms. On compte les bips en entiers : additionner des fractions de seconde finit par en glisser un de trop.
    for (let i = 0; i < Math.round(duree / 0.042); i++) {
      const t = i * 0.042
      graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 900 + (graine / 4294967296) * 1700
      gain.gain.setValueAtTime(0.0001, now + t)
      gain.gain.linearRampToValueAtTime(0.014, now + t + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.032)
      osc.connect(gain).connect(audio.destination)
      osc.start(now + t)
      osc.stop(now + t + 0.04)
    }
  } catch {
    // Pas d'audio disponible.
  }
}

// La projection : pendant que les années défilent, une note grimpe de deux octaves et enfle, sous les tics.
export function sonMontee(duree = 1.6) {
  try {
    const audio = contexte()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const filtre = audio.createBiquadFilter()
    const gain = audio.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(110, now)
    osc.frequency.exponentialRampToValueAtTime(440, now + duree)
    filtre.type = 'lowpass'
    filtre.frequency.setValueAtTime(300, now)
    filtre.frequency.exponentialRampToValueAtTime(2400, now + duree)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.035, now + duree * 0.9)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duree + 0.15)
    osc.connect(filtre).connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + duree + 0.2)
  } catch {
    // Pas d'audio disponible.
  }
}

// --- Le défilé des souvenirs : tout est programmé d'un coup sur l'horloge audio, sans minuterie, pour que rien
// ne se décale de l'image. `vols` : le départ et la durée de chaque souvenir (en millisecondes), son année,
// et s'il est partiel. `present` : l'instant où l'on dépasse le présent. `fin` : le dernier souvenir est passé.
// Renvoie de quoi tout couper (si l'on passe l'intro).
export function sonDefile(vols: { t: number; duree: number; annee: number; partiel: boolean }[], present: number, fin: number): () => void {
  try {
    const audio = contexte()
    const depart = audio.currentTime + 0.03
    const a = (ms: number) => depart + ms / 1000
    const sortie = audio.createGain()
    sortie.gain.value = 1
    sortie.connect(audio.destination)

    // Le vent du tunnel : un souffle qui monte et enfle jusqu'au dernier souvenir.
    const vent = audio.createBufferSource()
    vent.buffer = bruit(audio)
    vent.loop = true
    const filtre = audio.createBiquadFilter()
    filtre.type = 'bandpass'
    filtre.Q.value = 0.7
    filtre.frequency.setValueAtTime(240, depart)
    filtre.frequency.exponentialRampToValueAtTime(3600, a(fin))
    const force = audio.createGain()
    force.gain.setValueAtTime(0.0001, depart)
    force.gain.exponentialRampToValueAtTime(0.075, a(fin * 0.92))
    force.gain.exponentialRampToValueAtTime(0.0001, a(fin) + 0.2)
    vent.connect(filtre).connect(force).connect(sortie)
    vent.start(depart)
    vent.stop(a(fin) + 0.25)

    // Un cœur qui bat sous le tout, de plus en plus vite : deux coups sourds, puis un silence qui raccourcit.
    const coup = (quand: number, volume: number) => {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(96, quand)
      osc.frequency.exponentialRampToValueAtTime(52, quand + 0.14)
      gain.gain.setValueAtTime(0.0001, quand)
      gain.gain.linearRampToValueAtTime(volume, quand + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, quand + 0.2)
      osc.connect(gain).connect(sortie)
      osc.start(quand)
      osc.stop(quand + 0.22)
    }
    for (let quand = depart + 0.1, ecart = 0.82; quand < a(fin) - 0.2; quand += ecart, ecart = Math.max(0.3, ecart * 0.9)) {
      coup(quand, 0.13)
      coup(quand + ecart * 0.3, 0.085)
    }

    // Chaque souvenir : un déclic quand il apparaît au fond, et sa note d'année quand il nous frôle.
    // Les souvenirs du futur sonnent une octave plus bas et tremblent : ils sont à moitié effacés.
    for (const vol of vols) {
      glisse(audio, 3200, 5200, a(vol.t), 0.03, 0.03, sortie)
      const passage = a(vol.t + vol.duree * 0.82)
      if (!vol.partiel) {
        verre(audio, noteDe(vol.annee) * 2, passage, 0.5, 0.034, sortie)
        continue
      }
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(noteDe(vol.annee), passage)
      osc.frequency.linearRampToValueAtTime(noteDe(vol.annee) * 0.94, passage + 0.3)
      gain.gain.setValueAtTime(0.0001, passage)
      gain.gain.linearRampToValueAtTime(0.04, passage + 0.01)
      gain.gain.setValueAtTime(0.012, passage + 0.06)
      gain.gain.linearRampToValueAtTime(0.03, passage + 0.12)
      gain.gain.exponentialRampToValueAtTime(0.0001, passage + 0.34)
      osc.connect(gain).connect(sortie)
      osc.start(passage)
      osc.stop(passage + 0.36)
    }

    // Le passage du présent : un coup plus fort, et la note de verre de 2026.
    coup(a(present), 0.2)
    verre(audio, noteDe(2026), a(present), 0.9, 0.05, sortie)

    // La fin : tout est aspiré (un souffle qui redescend), un silence, puis la note de verre de 2026, seule.
    glisse(audio, 5200, 140, a(fin), 0.5, 0.09, sortie)
    verre(audio, noteDe(2026) * 2, a(fin) + 0.75, 2.4, 0.05, sortie)
    verre(audio, noteDe(2026), a(fin) + 0.75, 2.8, 0.03, sortie)

    return () => sortie.gain.setTargetAtTime(0.0001, audio.currentTime, 0.04)
  } catch {
    return () => {}
  }
}

// La musique n'a le droit de jouer que si le visiteur a déjà fait un geste (un navigateur la refuse avant),
// s'il n'a pas coupé le son, s'il n'a pas mis la visite en pause, et si l'onglet est à l'écran.
// Sur téléphone, le bouton « Pause » est le moyen le plus direct de la faire taire.
// Pendant l'intro, elle attend : on y entend le clavier et Obscura, la musique arrive avec le musée.
export function musiquePermise({ geste, son, pause, cache, intro = false }: { geste: boolean; son: boolean; pause: boolean; cache: boolean; intro?: boolean }) {
  return geste && son && !pause && !cache && !intro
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
