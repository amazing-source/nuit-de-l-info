import { blancSuivant } from './porte'
import { gesteFait, sonRetour } from './sfx'
import { useVisit } from './state'
import { franchir, trajet } from './trajet'

// La traversée de la porte du présent, côté page : le bouton qui la lance, et l'écran qui blanchit
// au rythme de l'embarcation (une opacité écrite quand elle change, sans repasser par React).

// Lance la traversée : l'embarcation repart, et le son du retour si le visiteur l'a laissé allumé.
export function lancerTraversee() {
  if (trajet.franchit) return
  franchir()
  if (gesteFait() && useVisit.getState().son) sonRetour()
}

// L'écran blanc suit l'embarcation, image par image. Renvoie de quoi arrêter.
export function suivreEblouissement(voile: () => { style: { opacity: string } } | null) {
  let image = 0
  let avant = 0
  let blanc = 0
  const pas = (heure: number) => {
    // Une image en retard (onglet caché, machine lente) ne compte pas plus qu'un dixième de seconde.
    const dt = avant ? Math.min(0.1, (heure - avant) / 1000) : 0
    avant = heure
    const suivant = blancSuivant(blanc, trajet.d, trajet.franchit, dt)
    const element = voile()
    if (element && suivant !== blanc) element.style.opacity = suivant.toFixed(3)
    blanc = suivant
    image = requestAnimationFrame(pas)
  }
  image = requestAnimationFrame(pas)
  return () => cancelAnimationFrame(image)
}
