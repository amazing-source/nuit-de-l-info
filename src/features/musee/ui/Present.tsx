import { m } from 'motion/react'
import { PRESENT } from '../data/stops'
import { allerA } from '../trajet'
import { useVisit } from '../state'
import { apparition, ligne } from './Cartel'

// Le seuil du présent : la frontière entre ce qui est arrivé et ce dont on se souvient.
// C'est ici qu'on annonce la limite de temps, et qu'on peut la couper avant de la rencontrer.
export default function Present() {
  const sansChrono = useVisit((s) => s.sansChrono)
  const toggleSansChrono = useVisit((s) => s.toggleSansChrono)

  return (
    <section
      id="present"
      data-stop
      tabIndex={-1}
      aria-labelledby="titre-present"
      className="relative flex min-h-svh items-center justify-center px-5 py-24 text-center outline-none print:hidden"
    >
      <div aria-hidden className="voile voile-centre" />
      <m.div variants={apparition} initial="hidden" whileInView="show" viewport={{ amount: 0.3 }} className="relative max-w-2xl">
        <m.p variants={ligne} className="etiquette text-signal">
          Vous êtes ici
        </m.p>
        <m.h2 variants={ligne} id="titre-present" className="mt-3">
          <span className="block font-display text-[clamp(6rem,21vw,15rem)] leading-[0.8] font-light tracking-[-0.03em] tabular-nums">
            2026
          </span>
          <span className="mt-5 block font-display text-2xl italic wide:text-3xl">Jeudi 3 décembre, 16 h 39</span>
        </m.h2>
        <m.p variants={ligne} className="mt-6 leading-relaxed text-paper/85 wide:text-lg">
          Derrière vous, vingt ans de réussites bien réelles. Devant vous, vingt ans que nous avons aperçus et qui n'ont
          pas encore eu lieu. Tout n'y a pas été facile, il y a eu des années terribles. Voici ce que l'Humanité a
          réussi malgré tout.
        </m.p>
        <m.p variants={ligne} className="mt-4 leading-relaxed wide:text-lg">
          Attention : nos souvenirs du futur <strong className="font-semibold text-signal">s'effacent pendant votre visite</strong>.
          Ancrez ceux que vous voulez transmettre.
        </m.p>
        <m.div variants={ligne} className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button type="button" onClick={() => allerA(PRESENT + 1)} className="bouton-ancrer">
            Entrer dans l'aile du futur <span aria-hidden>→</span>
          </button>
          <button type="button" onClick={toggleSansChrono} aria-pressed={sansChrono} className="bouton-secondaire">
            Visiter sans chrono
          </button>
        </m.div>
        <m.p variants={ligne} className="mt-4 text-sm text-paper/60">
          Sans chrono, rien ne s'efface : prenez tout votre temps.
        </m.p>
      </m.div>
    </section>
  )
}
