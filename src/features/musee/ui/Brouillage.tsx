import { useEffect, useRef } from 'react'
import { prng } from '../hasard'

// La panne d'Obscura, juste avant la plongée : un écran piraté. Il vire au rouge, le signal se brouille
// (neige, bandes qui se décalent, image qui se tord, texte corrompu, alerte qui clignote) et, à la fin,
// le verre se fend. `actif` : la panne a commencé. `fissure` : le verre se fend.
// Le filtre de distorsion est toujours dans la page, pour que le style de la panne puisse s'y référer.

const GLYPHES = '█▓▒░#@%&$01ABCDEF<>/\\|*+=?'
const LIGNES = 9
const LARGEUR = 46

// Les fissures, dans un repère de 100 × 62,5 (l'écran est en 16:10) : elles partent toutes du point d'impact.
const IMPACT = { x: 61, y: 26 }
const FISSURES = [
  'M61 26 L70 21 L78 23 L88 14 L100 11',
  'M61 26 L67 31 L74 30 L83 39 L92 41 L100 50',
  'M61 26 L59 35 L63 43 L60 52 L64 62.5',
  'M61 26 L52 30 L44 28 L35 35 L22 34 L10 42 L0 41',
  'M61 26 L55 19 L57 11 L50 4 L51 0',
  'M61 26 L64 17 L71 9 L70 0',
  'M61 26 L50 23 L41 17 L30 18 L18 9 L6 10',
  'M67 31 L66 38 L71 44',
  'M44 28 L42 21 L36 18',
  'M74 30 L80 27 L84 31',
  'M58 24 L61 22.5 L64 24 L64.5 27.5 L61 29.5 L57.5 27.5 Z',
]

export default function Brouillage({ actif, fissure }: { actif: boolean; fissure: boolean }) {
  const neige = useRef<HTMLCanvasElement>(null)
  const texte = useRef<HTMLPreElement>(null)
  const turbulence = useRef<SVGFETurbulenceElement>(null)
  const deplacement = useRef<SVGFEDisplacementMapElement>(null)

  useEffect(() => {
    if (!actif) return
    const hasard = prng(404)
    const contexte = neige.current?.getContext('2d')
    const image = contexte?.createImageData(160, 100)
    let n = 0
    let id = 0
    const boucle = () => {
      n++
      // La neige : des pixels gris, et un tiers de rouges.
      if (contexte && image) {
        const pixels = image.data
        for (let i = 0; i < pixels.length; i += 4) {
          const v = hasard() * 255
          const rouge = hasard() < 0.35
          pixels[i] = v
          pixels[i + 1] = rouge ? v * 0.15 : v
          pixels[i + 2] = rouge ? v * 0.15 : v
          pixels[i + 3] = 255
        }
        contexte.putImageData(image, 0, 0)
      }
      // Le texte corrompu, renouvelé une image sur deux.
      if (texte.current && n % 2 === 0) {
        texte.current.textContent = Array.from({ length: LIGNES }, () =>
          Array.from({ length: LARGEUR }, () => GLYPHES[Math.floor(hasard() * GLYPHES.length)]).join(''),
        ).join('\n')
      }
      // Le signal se tord par à-coups : l'intensité saute, la texture du bruit change.
      deplacement.current?.setAttribute('scale', String(hasard() < 0.3 ? 4 + hasard() * 10 : 18 + hasard() * 50))
      turbulence.current?.setAttribute('seed', String(n % 97))
      id = requestAnimationFrame(boucle)
    }
    id = requestAnimationFrame(boucle)
    return () => cancelAnimationFrame(id)
  }, [actif])

  return (
    <>
      <svg aria-hidden width="0" height="0" className="intro-filtres">
        <filter id="intro-brouillage" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence ref={turbulence} type="fractalNoise" baseFrequency="0.0015 0.2" numOctaves={1} seed={1} result="bruit" />
          <feDisplacementMap ref={deplacement} in="SourceGraphic" in2="bruit" scale={0} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      {actif && (
        <div aria-hidden className="intro-brouillage">
          <canvas ref={neige} width={160} height={100} className="intro-neige" />
          <div className="intro-rouge" />
          <div className="intro-balayage" />
          <pre ref={texte} className="intro-corrompu" />
          <p className="intro-alerte">
            <span className="intro-alerte-titre">⚠ Signal perdu</span>
            <span className="intro-alerte-code">erreur temporelle · 2046</span>
          </p>
          {fissure && (
            <svg className="intro-fissure" viewBox="0 0 100 62.5" preserveAspectRatio="none">
              {FISSURES.map((trace) => (
                <path key={trace} d={trace} />
              ))}
              <circle cx={IMPACT.x} cy={IMPACT.y} r={1.2} />
            </svg>
          )}
        </div>
      )}
    </>
  )
}
