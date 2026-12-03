import { useEffect } from 'react'
import { STOPS, type Stop } from './data/stops'
import { allerA } from './trajet'
import { useVisit } from './state'

// La visite guidée : l'embarcation avance toute seule de station en station.
// Avec la voix, c'est un audioguide (synthèse vocale du navigateur : aucun fichier, aucun service externe).

function texteDe(stop: Stop): string {
  if (stop.kind === 'present') {
    return "2026. Vous êtes ici. Derrière vous, vingt ans de réussites bien réelles. Devant vous, nos souvenirs du futur."
  }
  if (stop.kind === 'sortie') return 'Fin de la visite. Voici ce que vous rapportez en 2026.'
  if (stop.kind !== 'piece') return ''
  const p = stop.piece
  const suite = p.kind === 'souvenir' ? ` Déjà réel en 2026. ${p.seed.text}` : ''
  return `${p.year}. ${p.title}. ${p.cartel} ${p.story}${suite}`
}

// Temps de lecture silencieuse : environ trois mots par seconde, entre 6 et 22 secondes.
const lecture = (texte: string) => Math.min(22000, Math.max(6000, texte.split(/\s+/).length * 330))

// Renvoie false s'il n'y a pas de voix française : la visite continue alors au rythme de la lecture.
function parler(texte: string, fin: () => void): boolean {
  const synth = window.speechSynthesis
  if (!synth) return false
  const voix = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('fr'))
  if (!voix) return false
  // Phrase par phrase : certains navigateurs coupent les énoncés trop longs.
  const phrases = texte.match(/[^.!?…]+[.!?…]*/g) ?? [texte]
  synth.cancel()
  phrases.forEach((phrase, i) => {
    const enonce = new SpeechSynthesisUtterance(phrase.trim())
    enonce.voice = voix
    enonce.lang = voix.lang
    if (i === phrases.length - 1) {
      enonce.onend = fin
      enonce.onerror = fin
    }
    synth.speak(enonce)
  })
  return true
}

export function useVisiteGuidee() {
  const enCours = useVisit((s) => s.visite.enCours)
  const voix = useVisit((s) => s.visite.voix)
  const theme = useVisit((s) => s.visite.theme)

  useEffect(() => {
    if (!enCours) return
    let annule = false
    let minuteur = 0

    const arrets = STOPS.map((stop, index) => ({ stop, index })).filter(
      ({ stop }) =>
        stop.kind === 'present' ||
        stop.kind === 'sortie' ||
        (stop.kind === 'piece' && (theme === 'tout' || stop.piece.theme === theme)),
    )
    // On reprend là où se trouve le visiteur, pas au début.
    const active = useVisit.getState().active
    let k = Math.max(0, arrets.findIndex((a) => a.index >= active))

    const etape = () => {
      if (annule) return
      const arret = arrets[k++]
      if (!arret) {
        useVisit.getState().arreterVisite()
        return
      }
      allerA(arret.index)
      const texte = texteDe(arret.stop)
      // On attend que l'embarcation soit arrivée avant de parler (au plus vingt secondes, si elle n'arrive jamais).
      const depart = Date.now()
      const attendre = () => {
        if (annule) return
        const { active, enRoute } = useVisit.getState()
        if ((enRoute || active !== arret.index) && Date.now() - depart < 20000) {
          minuteur = window.setTimeout(attendre, 200)
          return
        }
        const suivant = () => {
          minuteur = window.setTimeout(etape, 900)
        }
        if (voix && parler(texte, suivant)) return
        minuteur = window.setTimeout(etape, lecture(texte))
      }
      minuteur = window.setTimeout(attendre, 400)
    }
    etape()

    // Le visiteur reprend la main avec Échap (ou en changeant de station lui-même, voir Musee.tsx).
    const arreter = (event: KeyboardEvent) => {
      if (event.key === 'Escape') useVisit.getState().arreterVisite()
    }
    window.addEventListener('keydown', arreter)

    return () => {
      annule = true
      window.clearTimeout(minuteur)
      window.speechSynthesis?.cancel()
      window.removeEventListener('keydown', arreter)
    }
  }, [enCours, voix, theme])
}
