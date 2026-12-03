import { useEffect } from 'react'
import { lireAncrages } from '../collectif'
import { SOUVENIRS, stopIndex, typo } from '../data/stops'
import { allerA } from '../trajet'
import { useVisit } from '../state'

// La sortie : ce que le visiteur rapporte en 2026. Chaque souvenir ancré repart avec son « premier pas » réel.
// C'est la seule section qui s'imprime (feuille de route).
export default function Sortie() {
  const etat = useVisit((s) => s.etat)
  const billet = useVisit((s) => s.billet)
  const saisie = useVisit((s) => s.saisie)
  const recommencer = useVisit((s) => s.recommencer)
  const collectif = useVisit((s) => s.collectif)
  // La mémoire collective : ce que tous les visiteurs ont ancré, lu à l'arrivée à la sortie.
  useEffect(() => {
    void lireAncrages().then((totaux) => {
      if (totaux) useVisit.getState().setCollectif(totaux)
    })
  }, [])

  const ancres = SOUVENIRS.filter((p) => etat[p.id] === 'ancre').length
  const total = SOUVENIRS.length
  const bilan =
    ancres === total
      ? 'Vous rapportez tous les souvenirs. La mémoire est intacte.'
      : ancres === 0
        ? "Vous n'avez encore ancré aucun souvenir. Ils vous attendent dans l'aile du futur."
        : `Vous rapportez ${ancres} souvenir${ancres > 1 ? 's' : ''} sur ${total}.`

  return (
    <section
      id="sortie"
      data-stop
      tabIndex={-1}
      aria-labelledby="titre-sortie"
      className="relative min-h-svh px-5 pt-28 pb-16 outline-none wide:px-14 print:p-0"
    >
      <div aria-hidden className="voile voile-sortie print:hidden" />
      <div className="relative max-w-2xl">
        <p className="etiquette text-paper/65">Sortie · retour en 2026</p>
        <h2 id="titre-sortie" className="mt-3 font-display text-[clamp(2.8rem,7.5vw,5.8rem)] leading-[0.95] font-light tracking-[-0.02em]">
          Ce que vous <em className="italic">rapportez</em>
        </h2>
        <p className="mt-5 leading-relaxed text-paper/85 wide:text-lg">
          {bilan} Chacun commence par quelque chose qui existe déjà.
        </p>

        <ol className="mt-9 space-y-7">
          {SOUVENIRS.map((piece) => {
            const e = etat[piece.id]
            return (
              <li key={piece.id} className="border-l-2 pl-4" style={{ borderColor: e === 'ancre' ? 'var(--color-signal)' : 'rgb(242 239 233 / 0.2)' }}>
                <p className={`etiquette ${e === 'ancre' ? 'text-signal' : 'text-paper/55'}`}>
                  {piece.year} · {e === 'ancre' ? 'ancré' : e === 'efface' ? 'effacé' : 'encore fragile'}
                </p>
                {e === 'efface' ? (
                  <p className="mt-1 font-display text-xl text-paper/45 italic">Ce souvenir s'est effacé.</p>
                ) : (
                  <>
                    <p className="mt-1 font-display text-xl wide:text-2xl">{typo(piece.title)}</p>
                    {collectif[piece.id] ? (
                      <p className="etiquette mt-1 text-paper/55 print:hidden">
                        Ancré {collectif[piece.id]} fois par les visiteurs du musée
                      </p>
                    ) : null}
                    {e === 'ancre' ? (
                      <p className="mt-1 leading-relaxed text-paper/75">Premier pas, déjà réel : {typo(piece.seed.text)}</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => allerA(stopIndex(piece.id))}
                        className="mt-1 text-sm text-paper/70 underline underline-offset-4 hover:text-paper print:hidden"
                      >
                        Retourner l'ancrer
                      </button>
                    )}
                  </>
                )}
              </li>
            )
          })}
        </ol>

        {billet && (
          <p className="etiquette mt-9 text-paper/60">
            Billet n° {billet}
            {saisie && <> · requête : « {saisie} »</>}
          </p>
        )}

        <div className="mt-8 flex flex-wrap gap-4 print:hidden">
          <button type="button" onClick={() => window.print()} className="bouton-ancrer">
            Imprimer ma feuille de route
          </button>
          <button
            type="button"
            onClick={() => {
              recommencer()
              allerA(0)
            }}
            className="bouton-secondaire"
          >
            Recommencer la visite
          </button>
        </div>

        <p className="mt-12 font-display text-2xl leading-snug italic wide:text-3xl">
          Un souvenir transmis ne s'efface pas. Le reste est à construire.
        </p>

        <footer className="mt-12 space-y-2 border-t border-paper/15 pt-6 text-sm leading-relaxed text-paper/60 print:hidden">
          <p>
            Fait en une nuit, du 3 au 4 décembre 2026, pour la 20<sup>e</sup> Nuit de l'Info. Les archives (2006 → 2026) sont
            réelles et sourcées. Les souvenirs (2027 → 2046) sont imaginés, à partir de faits réels de 2026. Maquettes de
            l'hélicoptère Ingenuity et du télescope James Webb : NASA. Musique : « Weltraum », de Träne, domaine public.
          </p>
          <p>
            Ce site ne dépose aucun cookie et ne sait rien de vous. Quand vous ancrez un souvenir, il ajoute seulement 1
            à un compteur commun.{' '}
            <a
              href="https://github.com/amazing-source/nuit-de-l-info"
              target="_blank"
              rel="noreferrer noopener"
              className="underline underline-offset-4 hover:text-paper"
            >
              Code source
            </a>
          </p>
        </footer>
      </div>
    </section>
  )
}
