import { useEffect, useMemo, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../../lib/quality'
import { anneeDe, avancement, BLAGUES, pret, useChargement } from '../chargement'
import { prng } from '../hasard'

// L'écran de chargement, en pixel art : sous une lune, un petit wagon roule sur des rails de 2006 à 2046
// au rythme du vrai chargement du site (le code de la scène 3D, puis ses modèles). Pendant ce temps,
// des messages de chargement de la Nuit de l'Info défilent. `onFin` est appelé quand tout est prêt.

// Les motifs en pixels : une lettre par pixel, un point pour le vide.
const WAGON = [
  '.....kkkkkkk......',
  '....kddddddk......',
  '....kdwwwddk......',
  '..kkkkkkkkkkkkkk..',
  '..kddddddddddddky.',
  '..kooooooooooookyy',
  '..kddddddddddddky.',
  '..kkkkkkkkkkkkkk..',
  '...gg........gg...',
  '..gddg......gddg..',
  '...gg........gg...',
]
const LUNE = [
  '....llll...',
  '..lllll....',
  '.llll......',
  '.lll.......',
  'llll.......',
  'lll........',
  'lll........',
  'llll.......',
  '.lll.......',
  '.llll......',
  '..lllll....',
  '....llll...',
]
const COULEURS: Record<string, string> = {
  k: '#3a3a46',
  d: '#1c1c24',
  w: '#ffd8a0',
  o: '#ff5a1f',
  y: '#ffe9b0',
  g: '#8d8d99',
  l: '#f2e6c4',
}

function Pixels({ motif, taille, className }: { motif: string[]; taille: number; className?: string }) {
  const largeur = motif[0].length
  return (
    <svg
      aria-hidden
      className={className}
      width={largeur * taille}
      height={motif.length * taille}
      viewBox={`0 0 ${largeur} ${motif.length}`}
      shapeRendering="crispEdges"
    >
      {motif.flatMap((ligne, y) =>
        [...ligne].map((c, x) => (c === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={COULEURS[c]} />)),
      )}
    </svg>
  )
}

export default function Chargement({ onFin }: { onFin: () => void }) {
  const [avance, setAvance] = useState(0)
  const [blague, setBlague] = useState(0)
  const [fini, setFini] = useState(false)
  const affichee = useRef(0)

  // Les étoiles : toujours les mêmes, posées par un hasard reproductible.
  const etoiles = useMemo(() => {
    const hasard = prng(2026)
    return Array.from({ length: 70 }, () => ({ x: hasard() * 100, y: hasard() * 62, grande: hasard() < 0.18, delai: hasard() * 3 }))
  }, [])

  // L'avancement suit le vrai chargement, adouci pour ne pas sauter ; quand tout est prêt, le wagon finit sa course.
  useEffect(() => {
    const debut = performance.now()
    let avant = debut
    let image = 0
    let fermeture = 0
    const suivre = () => {
      const maintenant = performance.now()
      const ecoule = maintenant - debut
      // Adouci selon le temps écoulé, pas selon le nombre d'images : pareil sur une machine lente.
      const k = prefersReducedMotion ? 1 : 1 - Math.exp(-Math.min(0.25, (maintenant - avant) / 1000) * 6)
      avant = maintenant
      const etat = useChargement.getState()
      const cible = pret(etat, ecoule) ? 1 : avancement(etat, ecoule)
      affichee.current += (cible - affichee.current) * k
      setAvance(affichee.current)
      if (cible === 1 && affichee.current > 0.995) {
        setFini(true)
        fermeture = window.setTimeout(onFin, prefersReducedMotion ? 150 : 650)
        return
      }
      image = requestAnimationFrame(suivre)
    }
    image = requestAnimationFrame(suivre)
    return () => {
      cancelAnimationFrame(image)
      window.clearTimeout(fermeture)
    }
  }, [onFin])

  useEffect(() => {
    const id = window.setInterval(() => setBlague((n) => (n + 1) % BLAGUES.length), 1700)
    return () => window.clearInterval(id)
  }, [])

  const pourcent = Math.round(avance * 100)
  return (
    <div className={`chargement ${fini ? 'fini' : ''}`}>
      <div aria-hidden className="chargement-ciel">
        {etoiles.map((etoile, i) => (
          <span
            key={i}
            className={`chargement-etoile ${etoile.grande ? 'grande' : ''}`}
            style={{ left: `${etoile.x}%`, top: `${etoile.y}%`, animationDelay: `${etoile.delai}s` }}
          />
        ))}
        <Pixels motif={LUNE} taille={7} className="chargement-lune" />
      </div>

      <div className="chargement-titre">
        <p className="etiquette text-paper/60">Nuit de l’Info 2026 · 20e édition</p>
        <h1 className="chargement-nom">
          Souvenirs
          <br />
          du futur
        </h1>
      </div>

      <div
        className="chargement-voie"
        role="progressbar"
        aria-label="Chargement du musée"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pourcent}
      >
        <div className="chargement-wagon" style={{ left: `calc(${avance} * (100% - 7.5rem))` }}>
          <Pixels motif={WAGON} taille={7} />
          <span className="chargement-phare" />
        </div>
        <div aria-hidden className="chargement-rails" />
        <div aria-hidden className="chargement-annees">
          {[2006, 2016, 2026, 2036, 2046].map((annee) => (
            <span key={annee} className={annee <= anneeDe(avance) ? 'passee' : undefined}>
              {annee}
            </span>
          ))}
        </div>
      </div>

      <div aria-hidden className="chargement-pied">
        <p className="chargement-compteur">
          {String(pourcent).padStart(3, '0')}
          <span>%</span>
        </p>
        <p key={blague} className="chargement-blague">
          {BLAGUES[blague]}
        </p>
      </div>
    </div>
  )
}
