import { useEffect, useMemo, useState } from 'react'
import { PIECES } from '../data/pieces'
import { prng } from '../hasard'
import { cadenceDefile } from '../intro'
import { sonAnnee, sonArrivee } from '../sfx'

// Après la plongée dans l'écran : tous les souvenirs du musée défilent, de 2007 à 2046, de plus en plus vite,
// comme une vie devant les yeux. Ceux du futur passent à moitié effacés. Puis le retour au présent.
// `sonPermis` dit si l'on a le droit de faire du bruit ; `onFin` mène à l'entrée du musée.

const SOUVENIRS = [...PIECES].sort((a, b) => a.year - b.year)
const image = (id: string) => `${import.meta.env.BASE_URL}souvenirs/${id}.webp`

export default function Defile({ sonPermis, onFin }: { sonPermis: () => boolean; onFin: () => void }) {
  // -1 : l'éclair blanc de la plongée ; ensuite, l'index du souvenir affiché ; SOUVENIRS.length : le retour au présent.
  const [rang, setRang] = useState(-1)
  // Chaque souvenir a sa petite position, son angle et son grain : toujours les mêmes, d'une visite à l'autre.
  const poses = useMemo(() => {
    const hasard = prng(2046)
    return SOUVENIRS.map(() => ({ x: (hasard() - 0.5) * 16, y: (hasard() - 0.5) * 10, angle: (hasard() - 0.5) * 8 }))
  }, [])

  useEffect(() => {
    const minuteries: number[] = []
    let t = 280
    cadenceDefile(SOUVENIRS.length).forEach((duree, i) => {
      minuteries.push(
        window.setTimeout(() => {
          setRang(i)
          if (sonPermis()) sonAnnee(SOUVENIRS[i].year)
        }, t),
      )
      t += duree
    })
    minuteries.push(
      window.setTimeout(() => {
        setRang(SOUVENIRS.length)
        if (sonPermis()) sonArrivee(2026)
      }, t),
    )
    minuteries.push(window.setTimeout(onFin, t + 2100))
    return () => minuteries.forEach((minuterie) => window.clearTimeout(minuterie))
    // Le défilé ne se joue qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const souvenir = rang >= 0 && rang < SOUVENIRS.length ? SOUVENIRS[rang] : null
  const pose = souvenir ? poses[rang] : null
  return (
    <div className="defile" aria-hidden>
      <div className="defile-traits" />
      {rang === -1 && <div className="defile-eclair" />}
      {souvenir && pose && (
        <div key={souvenir.id} className={`defile-souvenir ${souvenir.kind === 'souvenir' ? 'partiel' : ''}`}>
          <p className="defile-annee">{souvenir.year}</p>
          <div className="defile-image" style={{ translate: `${pose.x}vmin ${pose.y}vmin`, rotate: `${pose.angle}deg` }}>
            {souvenir.id === 'trou-noir' ? <div className="defile-trou-noir" /> : <img src={image(souvenir.id)} alt="" decoding="async" />}
          </div>
          <p className="defile-titre">{souvenir.title}</p>
        </div>
      )}
      {rang === SOUVENIRS.length && (
        <div className="defile-retour">
          <p className="defile-retour-annee">2026</p>
          <p className="defile-retour-texte">Retour au présent. Vos souvenirs du futur s’effacent déjà.</p>
        </div>
      )}
    </div>
  )
}

// Les images du défilé, demandées à l'avance pour qu'aucune ne manque à l'appel.
export function precharger() {
  for (const piece of SOUVENIRS) {
    if (piece.id === 'trou-noir') continue
    const img = new Image()
    img.src = image(piece.id)
  }
}
