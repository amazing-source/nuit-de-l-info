import { useEffect, type CSSProperties } from 'react'
import { lireAncrages } from '../collectif'
import { SOUVENIRS, stopIndex, typo } from '../data/stops'
import { useVisit, type Etat } from '../state'
import { allerA } from '../trajet'
import { lancerTraversee } from '../traversee'

// La sortie, en deux temps.
// D'abord la porte du présent : la voie y entre, on voit d'un coup d'œil ce qu'on rapporte, et on la franchit.
// Puis le présent : on ressort de la lumière dans la nuit de 2026, avec sa feuille de route. Chaque souvenir rapporté
// y brille dans sa sphère, avec son « premier pas » réel ; un souvenir fragile y est terne, un souvenir effacé presque
// invisible. C'est la seule section qui s'imprime.
// `directe` : sans porte à franchir (la version texte du musée), on lit tout de suite la feuille de route.

const NOMS: Record<Etat, string> = { ancre: 'ancré', efface: 'effacé', fragile: 'encore fragile' }

// Le rendu Blender de chaque souvenir, sur fond noir : il devient la sphère du souvenir sur la feuille de route.
const vignette = (id: string) => `${import.meta.env.BASE_URL}souvenirs/${id}.webp`
// Les souvenirs arrivent un à un, une fois la lumière de la porte retombée.
const rang = (i: number) => ({ '--rang': i }) as CSSProperties

function bilanDe(ancres: number, total: number) {
  if (ancres === total) return 'Vous rapportez tous les souvenirs. La mémoire est intacte.'
  if (ancres === 0) return "Vous n'avez encore ancré aucun souvenir. Ils vous attendent dans l'aile du futur."
  return `Vous rapportez ${ancres} souvenir${ancres > 1 ? 's' : ''} sur ${total}.`
}

// Devant la porte : cinq jetons, un par souvenir du futur, et le bouton qui fait repartir l'embarcation.
function Porte({ etat, bilan }: { etat: Record<string, Etat>; bilan: string }) {
  const aAncrer = SOUVENIRS.find((piece) => etat[piece.id] === 'fragile')
  return (
    // Devant la porte, on est encore en 2046 : la police du futur.
    <div className="sortie-porte" data-ere="futur">
      <p className="etiquette text-paper/65">Terminus · la voie entre dans la porte</p>
      <h2 id="titre-sortie" className="sortie-titre">
        La porte du <em>présent</em>
      </h2>
      <p className="sortie-bilan">{bilan}</p>
      <ul className="sortie-jetons" aria-label="Vos souvenirs du futur">
        {SOUVENIRS.map((piece) => (
          <li key={piece.id} data-etat={etat[piece.id]}>
            <span aria-hidden>{piece.year}</span>
            <span className="sr-only">
              {piece.year} : {NOMS[etat[piece.id]]}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" onClick={lancerTraversee} className="bouton-ancrer">
          Franchir la porte <span aria-hidden>→</span>
        </button>
        {aAncrer && (
          <button type="button" onClick={() => allerA(stopIndex(aAncrer.id))} className="text-sm text-paper/70 underline underline-offset-4 hover:text-paper">
            Ancrer d'abord ce qui manque
          </button>
        )}
      </div>
    </div>
  )
}

// Le présent : la feuille de route, souvenir par souvenir.
function Present({ etat, bilan }: { etat: Record<string, Etat>; bilan: string }) {
  const billet = useVisit((s) => s.billet)
  const saisie = useVisit((s) => s.saisie)
  const recommencer = useVisit((s) => s.recommencer)
  const collectif = useVisit((s) => s.collectif)
  return (
    <div className="sortie-feuille">
      <p className="sortie-date">Le présent · 2026</p>
      <h2 id="titre-sortie" className="sortie-titre">
        Ce que vous <em>rapportez</em>
      </h2>
      <p className="sortie-bilan">{bilan} Chacun commence par quelque chose qui existe déjà.</p>

      <ol className="sortie-souvenirs">
        {SOUVENIRS.map((piece, i) => {
          const e = etat[piece.id]
          return (
            <li key={piece.id} data-etat={e} style={rang(i)}>
              <img src={vignette(piece.id)} alt="" width={360} height={360} decoding="async" className="sortie-vignette print:hidden" />
              <p className="sortie-annee">
                <span className="police-ere" data-ere="futur">
                  {piece.year}
                </span>{' '}
                · {NOMS[e]}
              </p>
              {e === 'efface' ? (
                <p className="sortie-efface">Ce souvenir s'est effacé.</p>
              ) : (
                <>
                  <p className="sortie-nom">{typo(piece.title)}</p>
                  {collectif[piece.id] ? <p className="sortie-collectif print:hidden">Ancré {collectif[piece.id]} fois par les visiteurs du musée</p> : null}
                  {e === 'ancre' ? (
                    <p className="sortie-pas">Premier pas, déjà réel : {typo(piece.seed.text)}</p>
                  ) : (
                    <button type="button" onClick={() => allerA(stopIndex(piece.id))} className="sortie-lien print:hidden">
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
        <p className="sortie-billet">
          Billet n° {billet}
          {saisie && <> · requête : « {saisie} »</>}
        </p>
      )}

      <div className="mt-8 flex flex-wrap gap-4 print:hidden">
        <button type="button" onClick={() => window.print()} className="sortie-bouton">
          Imprimer ma feuille de route
        </button>
        <button
          type="button"
          onClick={() => {
            recommencer()
            allerA(0)
          }}
          className="sortie-bouton secondaire"
        >
          Recommencer la visite
        </button>
      </div>

      <p className="sortie-envoi">Un souvenir transmis ne s'efface pas. Le reste est à construire.</p>

      <details className="sortie-propos print:hidden">
        <summary>À propos de ce musée</summary>
        <p>
          Fait en une nuit, du 3 au 4 décembre 2026, pour la 20<sup>e</sup> Nuit de l'Info. Les archives (2006 → 2026) sont réelles
          et sourcées. Les souvenirs (2027 → 2046) sont imaginés, à partir de faits réels de 2026. Maquettes de l'hélicoptère
          Ingenuity et du télescope James Webb : NASA. Musique : « Weltraum », de Träne, domaine public.
        </p>
        <p>
          Ce site ne dépose aucun cookie et ne sait rien de vous. Quand vous ancrez un souvenir, il ajoute seulement 1 à un
          compteur commun.{' '}
          <a href="https://github.com/amazing-source/nuit-de-l-info" target="_blank" rel="noreferrer noopener">
            Code source
          </a>
        </p>
      </details>
    </div>
  )
}

export default function Sortie({ directe = false }: { directe?: boolean }) {
  const etat = useVisit((s) => s.etat)
  const franchi = useVisit((s) => s.franchi)
  // La mémoire collective : ce que tous les visiteurs ont ancré, lu à l'arrivée à la sortie.
  useEffect(() => {
    void lireAncrages().then((totaux) => {
      if (totaux) useVisit.getState().setCollectif(totaux)
    })
  }, [])

  const present = franchi || directe
  const bilan = bilanDe(SOUVENIRS.filter((piece) => etat[piece.id] === 'ancre').length, SOUVENIRS.length)
  return (
    <section
      id="sortie"
      data-stop
      tabIndex={-1}
      aria-labelledby="titre-sortie"
      className={`sortie ${present ? 'present' : ''} relative min-h-svh px-5 pt-36 pb-16 outline-none wide:px-14 wide:pt-28 print:p-0`}
    >
      {!present && <div aria-hidden className="voile voile-porte print:hidden" />}
      <div className={`relative ${present ? 'max-w-6xl' : 'max-w-2xl'}`}>
        {present ? <Present etat={etat} bilan={bilan} /> : <Porte etat={etat} bilan={bilan} />}
      </div>
    </section>
  )
}
