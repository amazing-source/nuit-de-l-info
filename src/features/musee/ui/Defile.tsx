import { useEffect, useMemo, type CSSProperties } from 'react'
import { PIECES } from '../data/pieces'
import { jouerDefile, planDefile } from '../defile'
import { ereTypo } from '../polices'

// Après la plongée dans l'écran : un tunnel. Tous les souvenirs du musée arrivent du fond et nous frôlent,
// de 2007 à 2046, de plus en plus vite, comme une vie devant les yeux. Le tunnel prend la couleur de chaque époque ;
// passé le présent, les souvenirs du futur arrivent à moitié effacés. Puis tout s'éteint : retour en 2026.
// Le plan du vol vient de defile.ts ; ici, chaque élément reçoit son départ et sa durée en variables CSS,
// et le navigateur anime tout seul. `sonPermis` dit si l'on a le droit de faire du bruit ; `onFin` mène à l'entrée du musée.

const image = (id: string) => `${import.meta.env.BASE_URL}souvenirs/${id}.webp`
const reglages = (valeurs: Record<`--${string}`, string | number>) => valeurs as CSSProperties
// Les portiques du tunnel : les mêmes que ceux du musée, un par année, qui nous passent autour.
const PORTIQUES = [0, 1, 2, 3, 4, 5]

export default function Defile({ sonPermis, onFin }: { sonPermis: () => boolean; onFin: () => void }) {
  const plan = useMemo(() => planDefile(), [])
  // Un souvenir parti plus tôt est plus près de nous : il doit être dessiné par-dessus ceux qui le suivent.
  // Le navigateur dessine dans l'ordre de la page, donc on y met les derniers partis en premier.
  const duFondVersNous = useMemo(() => [...plan.vols].reverse(), [plan])
  // Le défilé ne se joue qu'une fois.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => jouerDefile(plan, sonPermis(), onFin), [])

  return (
    <div className="defile" aria-hidden>
      <div className="defile-traits" />
      {plan.epoques.map((epoque) => (
        <div
          key={epoque.couleur}
          className="defile-teinte"
          style={reglages({ '--t': `${epoque.t}ms`, '--d': `${epoque.duree}ms`, '--c': epoque.couleur })}
        />
      ))}
      <p className="defile-compteur">
        {plan.vols.map((vol) => (
          <span key={vol.id} data-ere={ereTypo(vol.annee)} className="police-ere" style={reglages({ '--t': `${vol.t}ms`, '--d': `${vol.suivant}ms` })}>
            {vol.annee}
          </span>
        ))}
      </p>
      <div className="defile-tunnel">
        {PORTIQUES.map((i) => (
          <span key={i} className="defile-portique" style={reglages({ '--i': i })} />
        ))}
        {duFondVersNous.map((vol) => (
          <figure
            key={vol.id}
            className={`defile-vol ${vol.partiel ? 'partiel' : ''}`}
            style={reglages({
              '--t': `${vol.t}ms`,
              '--d': `${vol.duree}ms`,
              '--x': `${vol.x}vmin`,
              '--y': `${vol.y}vmin`,
              '--a': `${vol.angle}deg`,
              '--c': vol.couleur,
            })}
          >
            <div className="defile-vignette">
              {vol.id === 'trou-noir' ? <div className="defile-trou-noir" /> : <img src={image(vol.id)} alt="" decoding="async" />}
            </div>
            <figcaption>
              <span className="defile-vol-annee police-ere" data-ere={ereTypo(vol.annee)}>
                {vol.annee}
              </span>
              <span className="defile-vol-titre police-ere" data-ere={ereTypo(vol.annee)}>
                {vol.titre}
              </span>
              {vol.partiel && <span className="defile-vol-reste">souvenir partiel · {vol.reste} %</span>}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="defile-present" style={reglages({ '--t': `${plan.present}ms` })}>
        <span>2026 · le présent</span>
      </div>
      <div className="defile-eclair" />
      <div className="defile-implosion" style={reglages({ '--t': `${plan.fin}ms` })} />
      <div className="defile-retour" style={reglages({ '--t': `${plan.fin + 380}ms` })}>
        <p className="defile-retour-annee">2026</p>
        <p className="defile-retour-texte">Retour au présent. Vos souvenirs du futur s’effacent déjà.</p>
      </div>
    </div>
  )
}

// Les images du défilé, demandées à l'avance pour qu'aucune ne manque à l'appel.
export function precharger() {
  for (const piece of PIECES) {
    if (piece.id === 'trou-noir') continue
    const img = new Image()
    img.src = image(piece.id)
  }
}
