import { useState, type CSSProperties } from 'react'
import { m } from 'motion/react'
import { FAMILLES, THEMES } from '../data/pieces'
import { compterAncrage, rang } from '../collectif'
import { anchorId, STOPS, typo, type Stop } from '../data/stops'
import { allerA } from '../trajet'
import { useVisit } from '../state'
import { ereTypo } from '../polices'

// Les lignes du cartel arrivent l'une après l'autre quand la section entre à l'écran.
export const apparition = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }
export const ligne = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.2, 0.8, 0.2, 1] as const } },
}

// L'histoire est dépliée d'office seulement si l'écran est assez haut pour tout montrer.
const estLarge = () => window.matchMedia('(min-width: 768px) and (min-aspect-ratio: 6/5) and (min-height: 820px)').matches

const nomCourt = (stop: Stop) =>
  stop.kind === 'piece' ? String(stop.piece.year) : stop.kind === 'present' ? '2026' : stop.kind === 'seuil' ? 'Entrée' : 'Sortie'

// Un cartel = la section HTML d'une pièce. Tout le contenu est ici ; la sculpture 3D d'à côté est décorative.
export default function Cartel({ stop, index, numero }: { stop: Extract<Stop, { kind: 'piece' }>; index: number; numero: number }) {
  const piece = stop.piece
  const souvenir = piece.kind === 'souvenir'
  const nettete = useVisit((s) => (souvenir ? s.nettete[piece.id] : 1))
  const etat = useVisit((s) => (souvenir ? s.etat[piece.id] : null))
  const ancrer = useVisit((s) => s.ancrer)
  const examiner = useVisit((s) => s.examiner)
  const collectif = useVisit((s) => s.collectif[piece.id])
  // Ancrer, puis l'ajouter à la mémoire collective : la base répond avec le nombre de visiteurs qui l'ont fait.
  const ancrerIci = () => {
    ancrer(piece.id)
    void compterAncrage(piece.id).then((total) => {
      if (total) useVisit.getState().setCollectif({ [piece.id]: total })
    })
  }
  // Sur grand écran l'histoire est dépliée ; sur téléphone elle reste repliée pour laisser voir la sculpture.
  const [histoire, setHistoire] = useState(estLarge)
  const [reel, setReel] = useState(estLarge)

  const efface = etat === 'efface'
  const pourcent = Math.round(nettete * 100)
  // La sculpture est d'un côté, le cartel de l'autre.
  const aDroite = stop.side === -1
  const precedent = STOPS[index - 1]
  const suivant = STOPS[index + 1]

  return (
    <section
      id={anchorId(stop)}
      data-stop
      tabIndex={-1}
      aria-labelledby={`titre-${piece.id}`}
      className={`relative flex min-h-svh items-end px-5 pt-24 pb-8 outline-none wide:items-center wide:px-14 wide:pt-24 wide:pb-16 print:hidden ${aDroite ? 'wide:justify-end' : 'wide:justify-start'}`}
    >
      <div aria-hidden className={`voile ${aDroite ? 'voile-droite' : 'voile-gauche'}`} />
      <m.article
        variants={apparition}
        initial="hidden"
        whileInView="show"
        viewport={{ amount: 0.25 }}
        data-etat={etat ?? 'archive'}
        style={{ '--nettete': nettete } as CSSProperties}
        className="cartel relative w-full max-w-[34rem]"
        data-ere={ereTypo(piece.year)}
      >
        <m.p variants={ligne} className="etiquette flex flex-wrap items-center gap-x-3 gap-y-1 text-paper/65">
          <span>N° {String(numero).padStart(2, '0')}</span>
          <span aria-hidden>·</span>
          <span className={souvenir ? 'text-signal' : undefined}>
            {souvenir ? (
              <>
                Souvenir <span className="hidden wide:inline">du futur, </span>imaginé
              </>
            ) : (
              'Archive, réel'
            )}
          </span>
          <span aria-hidden>·</span>
          <span>{THEMES[piece.theme]}</span>
          <span aria-hidden>·</span>
          <span>{FAMILLES[piece.famille]}</span>
        </m.p>

        <m.h3 variants={ligne} id={`titre-${piece.id}`} className="mt-3">
          <span className="annee block font-display text-[clamp(3.75rem,min(11vw,13.5svh),9rem)] leading-[0.8] font-light tracking-[-0.03em] tabular-nums">
            {piece.year}
          </span>
          <span className="titre mt-3 block font-display text-[1.7rem] leading-[1.08] wide:text-[2.25rem]">{typo(piece.title)}</span>
        </m.h3>

        {efface ? (
          // Animation propre : ce paragraphe arrive après coup, il n'hérite pas de l'apparition du cartel.
          <m.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2 }}
            className="mt-5 font-display text-xl text-paper/70 italic"
          >
            Ce souvenir s'est effacé avant d'être transmis. Il n'en reste que la date.
          </m.p>
        ) : (
          <>
            <m.p variants={ligne} className="floutable mt-4 leading-relaxed text-paper/90 wide:text-[1.07rem]">
              {typo(piece.cartel)}
            </m.p>

            <m.details
              variants={ligne}
              open={histoire}
              onToggle={(event) => setHistoire(event.currentTarget.open)}
              className="floutable mt-3"
            >
              <summary className="etiquette w-fit cursor-pointer py-1 text-paper/65 hover:text-paper">
                {souvenir ? 'Ce dont je me souviens' : "L'histoire"}
              </summary>
              <p className="mt-2 leading-relaxed text-paper/75">{typo(piece.story)}</p>
              <p className="mt-2 text-sm text-paper/60">— {piece.who}</p>
            </m.details>

            {piece.kind === 'archive' ? (
              <m.p variants={ligne} className="mt-5 text-sm text-paper/65">
                Source :{' '}
                <a href={piece.source.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4 hover:text-paper">
                  {piece.source.label}
                </a>
              </m.p>
            ) : (
              <>
                {/* La partie réelle du souvenir : elle ne se floute jamais. */}
                <m.details
                  variants={ligne}
                  open={reel}
                  onToggle={(event) => setReel(event.currentTarget.open)}
                  className="mt-4 border-l-2 border-signal pl-4"
                >
                  <summary className="etiquette w-fit cursor-pointer py-1 text-signal">Déjà réel en 2026</summary>
                  <p className="mt-1 leading-relaxed text-paper/90">
                    {typo(piece.seed.text)}{' '}
                    <a
                      href={piece.seed.source.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-sm text-paper/65 underline underline-offset-4 hover:text-paper"
                    >
                      Source : {piece.seed.source.label}
                    </a>
                  </p>
                </m.details>

                <m.div variants={ligne} className="mt-5 flex min-h-12 flex-wrap items-center gap-x-5 gap-y-3">
                  {etat === 'ancre' ? (
                    <>
                      <p className="tampon">Souvenir ancré</p>
                      {collectif ? (
                        <p className="text-sm text-paper/75">
                          Vous êtes la <strong className="font-semibold text-signal">{rang(collectif)}</strong> personne à l'ancrer dans ce musée.
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={ancrerIci} className="bouton-ancrer">
                        Ancrer ce souvenir
                      </button>
                      <div className="flex items-center gap-3">
                        <div
                          role="meter"
                          aria-label="Netteté du souvenir"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pourcent}
                          className="h-1 w-24 overflow-hidden rounded-full bg-paper/15"
                        >
                          <div className="h-full bg-paper transition-[width] duration-200 ease-linear" style={{ width: `${pourcent}%` }} />
                        </div>
                        <span aria-hidden className="etiquette text-paper/70 tabular-nums">
                          {pourcent} %
                        </span>
                      </div>
                    </>
                  )}
                </m.div>
              </>
            )}
          </>
        )}

        {/* Dans la version texte, pas de caméra à faire tourner : les faits divers sont écrits à la suite du cartel. */}
        {!efface && (
          <div className="faits-en-ligne mt-5">
            <p className="etiquette text-paper/65">{souvenir ? 'Éclats de ce souvenir' : 'Faits divers'}</p>
            <ul className="mt-2 space-y-2">
              {piece.faits.map((fait) => (
                <li key={fait.titre} className="leading-relaxed text-paper/80">
                  <strong className="font-semibold text-paper">{typo(fait.titre)}.</strong> {typo(fait.texte)}
                  {fait.source && (
                    <>
                      {' '}
                      <a href={fait.source.url} target="_blank" rel="noreferrer noopener" className="text-sm text-paper/65 underline underline-offset-4 hover:text-paper">
                        Source : {fait.source.label}
                      </a>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!efface && (
          <m.p variants={ligne} className="examiner-ligne mt-5">
            <button type="button" onClick={examiner} className="bouton-examiner etiquette">
              <span aria-hidden className="bouton-examiner-oeil" />
              Examiner de près
              <span className="text-paper/55"> · {piece.faits.length + (souvenir ? 1 : 0)} faits</span>
            </button>
          </m.p>
        )}

        <m.nav variants={ligne} aria-label="Station précédente et suivante" className="conduite etiquette mt-6 flex gap-3">
          {precedent && (
            <button type="button" onClick={() => allerA(index - 1)} className="bouton-barre">
              <span aria-hidden>← </span>
              <span className="sr-only">Précédent : </span>
              {nomCourt(precedent)}
            </button>
          )}
          {suivant && (
            <button type="button" onClick={() => allerA(index + 1)} className="bouton-barre border-paper/50!">
              <span className="sr-only">Suivant : </span>
              {nomCourt(suivant)}
              <span aria-hidden> →</span>
            </button>
          )}
        </m.nav>
      </m.article>
    </section>
  )
}
