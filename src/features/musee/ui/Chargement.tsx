import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import { prefersReducedMotion } from '../../../lib/quality'
import { anneeDe, BLAGUES, ecouterTouche, etape, franchir, suivreChargement, tourner, useChargement } from '../chargement'
import { prng } from '../hasard'

// L'écran de chargement, en pixel art : sous une lune, une barre en blocs se remplit de 2006 à 2046 au rythme
// du vrai chargement du site (le code de la scène 3D, puis ses modèles), poussée par un petit wagon. Le pourcentage
// et ce qui arrive s'affichent dessous, avec des messages d'attente de la Nuit de l'Info.
// Quand tout est là, l'écran attend : « Entrer ». Ce geste est celui qui autorise le son (un navigateur le refuse avant) ;
// l'intro peut donc sonner dès sa première image. `onFin` est appelé une fois la porte franchie.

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

// Ce que l'écran montre, sans rien décider : le pourcentage, ce qui arrive, et, quand tout est prêt, la porte.
type Vue = {
  pourcent: number
  detail: string
  blague: string
  pret: boolean
  sortie: boolean
  entrer: (avecSon: boolean) => void
  racine?: Ref<HTMLDivElement>
}

export function Ecran({ pourcent, detail, blague, pret, sortie, entrer, racine }: Vue) {
  // Les étoiles : toujours les mêmes, posées par un hasard reproductible.
  const etoiles = useMemo(() => {
    const hasard = prng(2026)
    return Array.from({ length: 70 }, () => ({ x: hasard() * 100, y: hasard() * 52, grande: hasard() < 0.18, delai: hasard() * 3 }))
  }, [])

  return (
    <div ref={racine} className={`chargement ${pret ? 'pret' : ''} ${sortie ? 'fini' : ''}`}>
      <div aria-hidden className="chargement-ciel">
        {etoiles.map((etoile, i) => (
          <span
            key={i}
            className={`chargement-etoile ${etoile.grande ? 'grande' : ''}`}
            style={{ left: `${etoile.x}%`, top: `${etoile.y}%`, animationDelay: `${etoile.delai}s` }}
          />
        ))}
        <span className="chargement-filante" />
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

      <div className="chargement-voie">
        <div aria-hidden className="chargement-wagon">
          <Pixels motif={WAGON} taille={7} />
          <span className="chargement-phare" />
        </div>
        <div
          className="chargement-barre"
          role="progressbar"
          aria-label="Chargement du musée"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pourcent}
        >
          <div className="chargement-plein" />
          <div className="chargement-tete" />
        </div>
        <div aria-hidden className="chargement-annees">
          {[2006, 2016, 2026, 2036, 2046].map((annee) => (
            <span key={annee} className={annee <= anneeDe(pourcent / 100) ? 'passee' : undefined}>
              {annee}
            </span>
          ))}
        </div>
      </div>

      <div className="chargement-pied">
        <p aria-hidden className="chargement-compteur">
          {String(pourcent).padStart(3, '0')}
          <span>%</span>
        </p>
        <div className="chargement-etat">
          <p className="chargement-etape">{pret ? 'Prêt' : 'Chargement'}</p>
          <p className="chargement-detail">{detail}</p>
        </div>
        {pret ? (
          <div className="chargement-porte">
            <button type="button" autoFocus className="chargement-entrer" onClick={() => entrer(true)}>
              <span aria-hidden>▶</span> Entrer
            </button>
            <button type="button" className="chargement-muet" onClick={() => entrer(false)}>
              Entrer sans le son
            </button>
          </div>
        ) : (
          <p key={blague} aria-hidden className="chargement-blague">
            {blague}
          </p>
        )}
      </div>
    </div>
  )
}

export default function Chargement({ onFin }: { onFin: () => void }) {
  const racine = useRef<HTMLDivElement>(null)
  const [pourcent, setPourcent] = useState(0)
  const [blague, setBlague] = useState(0)
  const [pret, setPret] = useState(false)
  const [sortie, setSortie] = useState(false)
  const chargement = useChargement()

  // La barre suit le vrai chargement, image par image ; les messages d'attente tournent.
  useEffect(() => suivreChargement(() => racine.current, setPourcent, () => setPret(true), prefersReducedMotion), [])
  useEffect(() => tourner(() => setBlague((n) => (n + 1) % BLAGUES.length)), [])

  // La porte : un clic sur « Entrer », ou n'importe quelle touche. L'écran s'efface, puis on passe à la suite.
  const entrer = (avecSon: boolean) => {
    if (sortie) return
    setSortie(true)
    franchir(avecSon, onFin, prefersReducedMotion ? 150 : 650)
  }
  useEffect(() => (pret && !sortie ? ecouterTouche(() => entrer(true)) : undefined))

  return (
    <Ecran
      racine={racine}
      pourcent={pourcent}
      detail={pret ? 'Tout est là.' : etape(chargement)}
      blague={BLAGUES[blague]}
      pret={pret}
      sortie={sortie}
      entrer={entrer}
    />
  )
}
