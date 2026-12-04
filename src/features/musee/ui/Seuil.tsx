import { useRef, useState, type FormEvent } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import SplitTitle from '../../../components/SplitTitle'
import { prefersReducedMotion } from '../../../lib/quality'
import { allerA } from '../trajet'
import { useVisit } from '../state'

// L'entrée du musée. Le sujet le dit : « en saisissant n'importe quoi dans le prompt d'une obscure IA,
// vous vous êtes retrouvé projeté vingt ans dans le futur ». Le visiteur refait le voyage.
export default function Seuil() {
  const entrer = useVisit((s) => s.entrer)
  // Après l'intro, la requête est déjà faite : on monte directement à bord.
  const billet = useVisit((s) => s.billet)
  const saisieFaite = useVisit((s) => s.saisie)
  // null = pas de projection en cours ; sinon, le texte saisi.
  const [projection, setProjection] = useState<string | null>(null)

  // Le départ : l'embarcation quitte le quai pour la première station.
  const arriver = () => allerA(1)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const saisie = String(new FormData(event.currentTarget).get('saisie') ?? '')
      .trim()
      .slice(0, 80)
    entrer(saisie)
    // Sans animation : on entre directement.
    if (prefersReducedMotion) arriver()
    else setProjection(saisie)
  }

  return (
    <section
      id="seuil"
      data-stop
      className="relative flex min-h-svh flex-col justify-end px-5 pt-28 pb-10 wide:px-14 wide:pb-14 print:hidden"
    >
      <div aria-hidden className="voile voile-bas" />
      <div aria-hidden className="voile voile-gauche hidden wide:block" />
      <div className="relative max-w-3xl">
        <p className="etiquette text-paper/70">
          Nuit de l'Info 2026 · 20<sup>e</sup> édition
        </p>
        <SplitTitle className="mt-4 font-display text-[clamp(3.5rem,min(11vw,17svh),9rem)] leading-[0.92] font-light tracking-[-0.025em]">
          <span className="titre-passe block">Souvenirs</span>
          <em className="titre-futur block not-italic">du futur</em>
        </SplitTitle>
        <p className="mt-5 font-display text-xl text-paper/85 italic wide:text-2xl">
          Le musée des réussites de l'Humanité, 2006 → 2046
        </p>
        <p className="mt-5 max-w-xl leading-relaxed text-paper/80 wide:text-lg">
          Nous revenons de 2046. Nous y avons vu ce que l'Humanité a réussi, et nos souvenirs s'effacent déjà. Ce musée a été bâti
          en une nuit pour les transmettre avant qu'ils ne disparaissent.
        </p>

        {billet ? (
          <div className="mt-8 flex max-w-xl flex-wrap items-center gap-x-5 gap-y-3">
            <button type="button" onClick={arriver} className="bouton-ancrer">
              Monter à bord <span aria-hidden>→</span>
            </button>
            <p className="font-mono text-sm text-paper/70">
              <span className="text-signal">obscura ›</span> {saisieFaite || '…'}{' '}
              <span className="text-paper/45">· billet {billet}</span>
            </p>
          </div>
        ) : (
          <>
            <form
              onSubmit={onSubmit}
              className="mt-8 flex max-w-xl items-center gap-3 border-b border-paper/40 pb-2 transition-colors focus-within:border-signal"
            >
              <label htmlFor="saisie" className="sr-only">
                Votre requête à l'IA Obscura : saisissez n'importe quoi
              </label>
              <span aria-hidden className="font-mono text-sm whitespace-nowrap text-signal">
                obscura ›
              </span>
              <input
                id="saisie"
                name="saisie"
                type="text"
                autoComplete="off"
                maxLength={80}
                placeholder="n'importe quoi…"
                className="min-w-0 flex-1 bg-transparent py-2 font-mono text-base placeholder:text-paper/45 focus:outline-none"
              />
              <button type="submit" className="bouton-ancrer shrink-0">
                Partir <span aria-hidden>→</span>
              </button>
            </form>
            <p className="mt-3 text-sm text-paper/65">
              Une obscure IA vous projettera vingt ans plus loin.{' '}
              <a
                href="#galerie"
                onClick={(event) => {
                  event.preventDefault()
                  arriver()
                }}
                className="underline underline-offset-4 hover:text-paper"
              >
                Ou entrez directement
              </a>
              .
            </p>
          </>
        )}
      </div>

      {projection !== null && (
        <Projection
          saisie={projection}
          onDone={() => {
            setProjection(null)
            arriver()
          }}
        />
      )}
    </section>
  )
}

// Le voyage : 2026 → 2046 → 2026, en six secondes, que l'on peut passer. Ensuite, l'embarcation démarre.
function Projection({ saisie, onDone }: { saisie: string; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const annee = useRef<HTMLParagraphElement>(null)
  const timeline = useRef<gsap.core.Timeline | null>(null)

  useGSAP(
    () => {
      const compteur = { v: 2026 }
      const afficher = () => {
        if (annee.current) annee.current.textContent = String(Math.round(compteur.v))
      }
      timeline.current = gsap
        .timeline({ onComplete: onDone })
        .from(root.current, { autoAlpha: 0, duration: 0.3 })
        .from('.pj-1', { autoAlpha: 0, y: 10, duration: 0.3 })
        .from('.pj-2', { autoAlpha: 0, y: 10, duration: 0.3 }, '+=0.25')
        .to(compteur, { v: 2046, duration: 1.3, ease: 'power3.inOut', onUpdate: afficher }, '+=0.1')
        .from('.pj-3', { autoAlpha: 0, y: 10, duration: 0.35 }, '+=0.15')
        .to(compteur, { v: 2026, duration: 0.9, ease: 'power3.inOut', onUpdate: afficher }, '+=0.6')
        .from('.pj-4', { autoAlpha: 0, y: 10, duration: 0.35 }, '+=0.05')
        .to(root.current, { autoAlpha: 0, duration: 0.6 }, '+=0.9')
    },
    { scope: root },
  )

  const passer = () => {
    timeline.current?.kill()
    onDone()
  }

  return (
    <div ref={root} role="status" className="fixed inset-0 z-50 flex flex-col justify-center bg-ink px-6 wide:px-14">
      <p className="pj-1 font-mono text-sm text-paper/75">
        <span className="text-signal">obscura ›</span> {saisie || '…'}
      </p>
      <p className="pj-2 mt-2 font-mono text-sm text-paper/75">› requête incomprise. projection temporelle : + 20 ans.</p>
      <p
        ref={annee}
        aria-hidden
        className="my-4 font-display text-[clamp(6rem,27vw,21rem)] leading-none font-light tracking-[-0.03em] tabular-nums"
      >
        2026
      </p>
      <p className="pj-3 font-display text-2xl italic wide:text-3xl">Vous avez vu 2046.</p>
      <p className="pj-4 mt-2 font-display text-2xl text-paper/80 italic wide:text-3xl">
        Retour en 2026. Vos souvenirs s'effacent déjà.
      </p>
      <button
        type="button"
        onClick={passer}
        className="etiquette absolute right-6 bottom-6 underline underline-offset-4 wide:right-14 wide:bottom-10"
      >
        Passer
      </button>
    </div>
  )
}
