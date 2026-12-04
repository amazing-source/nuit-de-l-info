import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { isTouch, prefersReducedMotion } from '../../../lib/quality'
import { demandeDe, nettoyer, RANGEES, REPONSE, requeteDe, rythme, toucheDe } from '../intro'
import { gesteFait, noterGeste, ouvertureIntro, sonAnnee, sonBrouillage, sonCalcul, sonEnvoi, sonFissure, sonLigne, sonMontee, sonPlongee, sonTouche } from '../sfx'
import { useVisit } from '../state'
import Brouillage from './Brouillage'
import Defile, { precharger } from './Defile'

// L'intro, à la première personne : on est assis devant un écran, celui d'Obscura, une IA un peu obscure.
// On lui tape n'importe quoi ; si l'on ne tape rien, une main le fait pour nous. Obscura ne comprend pas,
// l'écran se met à bugger et nous aspire, et tous les souvenirs du musée défilent devant nos yeux, de 2007 à 2046.
// On se retrouve au point de départ du musée, prêt à monter à bord.
// `onFin` reçoit la requête tapée, ou null si l'on a passé l'intro sans rien envoyer.

type Phase = 'saisie' | 'reponse' | 'defile'

// Combien de temps on laisse au visiteur pour commencer à taper, avant que la main ne le fasse.
const ATTENTE = 2400

export default function Intro({ onFin }: { onFin: (saisie: string | null) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const champ = useRef<HTMLInputElement>(null)
  const annee = useRef<HTMLParagraphElement>(null)
  const [texte, setTexte] = useState('')
  const [phase, setPhase] = useState<Phase>('saisie')
  // La touche allumée, et un compteur pour rejouer son animation à chaque frappe.
  const [touche, setTouche] = useState<{ id: string; n: number } | null>(null)
  // La panne : l'écran se déchire et clignote juste avant la plongée.
  const [panne, setPanne] = useState(false)
  const [fissure, setFissure] = useState(false)
  const geste = useRef(false)
  const main = useRef(true)
  const envoyee = useRef<string | null>(null)

  // Le son n'est permis qu'après un geste du visiteur (le navigateur l'exige), et si le réglage « Son » est activé.
  // Ce geste a pu avoir lieu avant l'intro : le clic sur « Entrer », à la fin du chargement.
  const sonPermis = () => (geste.current || gesteFait()) && useVisit.getState().son
  // Le fond sonore de l'intro démarre dès qu'un geste le permet, une seule fois ; on garde de quoi l'éteindre à la plongée.
  const ambiance = useRef<(() => void) | null>(null)
  const sonner = () => {
    geste.current = true
    noterGeste()
    ambiance.current ??= ouvertureIntro(useVisit.getState().son)
  }
  useEffect(() => {
    if (gesteFait()) sonner()
    return () => ambiance.current?.()
  }, [])
  const allumer = (id: string | null) => {
    if (id) setTouche((avant) => ({ id, n: (avant?.n ?? 0) + 1 }))
  }

  const envoyer = (requete: string) => {
    if (envoyee.current !== null) return
    envoyee.current = nettoyer(requete)
    main.current = false
    setTexte(envoyee.current)
    allumer('entree')
    if (sonPermis()) sonEnvoi()
    setPhase('reponse')
  }

  // Sur ordinateur, le curseur clignote déjà dans le champ. Sur téléphone, on n'ouvre pas le clavier d'office.
  useEffect(() => {
    if (!isTouch) champ.current?.focus({ preventScroll: true })
    // Pendant qu'on tape, les images du défilé se chargent.
    precharger()
  }, [])

  // Échap passe l'intro.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onFin(envoyee.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onFin])

  // La main : si personne n'a rien tapé au bout de quelques secondes, une demande banale s'écrit toute seule,
  // au rythme d'une vraie frappe, puis part. Le visiteur peut reprendre la main à tout moment.
  useEffect(() => {
    const minuteries: number[] = []
    // Une requête venue de l'adresse (un lien donné par le serveur MCP à une IA) : la main la tape, sans attendre.
    const venue = requeteDe(window.location.search)
    const depart = window.setTimeout(() => {
      if (!main.current) return
      const demande = venue ?? demandeDe(new Date().getMinutes())
      const lettres = [...demande]
      let t = 0
      rythme(demande).forEach((delai, i) => {
        t += delai
        minuteries.push(
          window.setTimeout(() => {
            if (!main.current) return
            setTexte(lettres.slice(0, i + 1).join(''))
            allumer(toucheDe(lettres[i]))
            if (sonPermis()) sonTouche(lettres[i])
          }, t),
        )
      })
      minuteries.push(window.setTimeout(() => main.current && envoyer(demande), t + 650))
    }, venue ? 700 : ATTENTE)
    return () => {
      window.clearTimeout(depart)
      minuteries.forEach((minuterie) => window.clearTimeout(minuterie))
    }
    // La main ne démarre qu'une fois, à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // La réponse, puis le voyage : 2026 → 2046 → 2026, et la plongée dans l'écran.
  useGSAP(
    () => {
      if (phase !== 'reponse') return
      const compteur = { v: 2026 }
      let entendue = 2026
      const defiler = () => {
        const a = Math.round(compteur.v)
        if (annee.current) annee.current.textContent = String(a)
        if (a !== entendue) {
          entendue = a
          if (sonPermis()) sonAnnee(a)
        }
      }
      const ligne = () => sonPermis() && sonLigne()
      const tl = gsap
        .timeline({ onComplete: () => prefersReducedMotion && onFin(envoyee.current) })
        .from('.intro-bulle', { autoAlpha: 0, y: 10, duration: 0.3, onComplete: () => void (sonPermis() && sonCalcul(0.4)) })
        .from('.intro-ligne-1', { autoAlpha: 0, duration: 0.15, onStart: ligne }, '+=0.4')
        .from('.intro-ligne-2', { autoAlpha: 0, duration: 0.15, onStart: ligne }, '+=0.35')
        .from('.intro-projection', { autoAlpha: 0, duration: 0.3 }, '+=0.25')
        .to(compteur, { v: 2046, duration: 1.6, ease: 'power3.in', onUpdate: defiler, onStart: () => void (sonPermis() && sonMontee(1.6)) })
      if (prefersReducedMotion) {
        tl.to(root.current, { autoAlpha: 0, duration: 0.5 }, '+=1')
        return
      }
      // L'écran tient, puis se fait pirater : il vire au rouge, le signal se brouille, et le verre finit par se fendre.
      tl.call(
        () => {
          setPanne(true)
          if (sonPermis()) sonBrouillage(2.2)
        },
        [],
        '<0.6',
      )
        .call(
          () => {
            setFissure(true)
            if (sonPermis()) sonFissure()
          },
          [],
          '>0.35',
        )
        // La plongée : le clavier tombe, l'écran nous avale par ses fissures, un éclair blanc, et les souvenirs défilent.
        .call(
          () => {
            ambiance.current?.()
            if (sonPermis()) sonPlongee()
          },
          [],
          '+=0.55',
        )
        .to('.intro-clavier', { y: '45vh', autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, '<')
        .to('.intro-ecran', { scale: 6.5, duration: 1.25, ease: 'power3.in' }, '<0.1')
        .to('.intro-flash', { autoAlpha: 1, duration: 0.35 }, '<0.85')
        .call(() => setPhase('defile'), [], '>0.05')
    },
    { scope: root, dependencies: [phase] },
  )

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    envoyer(texte)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    sonner()
    main.current = false
    allumer(toucheDe(event.key))
    if (event.key.length === 1 && sonPermis()) sonTouche(event.key)
  }
  // La tête bouge un peu avec la souris : on est assis devant l'écran, pas devant une image.
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || prefersReducedMotion) return
    const scene = root.current
    scene?.style.setProperty('--ry', `${((event.clientX / window.innerWidth) * 2 - 1) * 2.2}deg`)
    scene?.style.setProperty('--rx', `${((event.clientY / window.innerHeight) * 2 - 1) * -1.6}deg`)
  }

  return (
    <div
      ref={root}
      className="intro"
      role="dialog"
      aria-modal="true"
      aria-label="Introduction : une requête à l’IA Obscura"
      onPointerMove={onPointerMove}
      onPointerDown={sonner}
    >
      <div className="intro-scene">
        <div className="intro-ecran">
          <div className={`intro-ecran-contenu ${phase !== 'saisie' ? 'intro-glitch' : ''} ${panne ? 'intro-panne' : ''}`}>
            <div className="intro-barre">
              <span aria-hidden className="intro-logo" />
              <span className="font-mono">obscura</span>
              <span className="intro-etat">
                <span className="intro-etat-long">projection temporelle · </span>en ligne
              </span>
            </div>

            <div className="intro-fil" aria-live="polite">
              {phase === 'saisie' ? (
                <div className="intro-accueil">
                  <p className="intro-question">Que voulez-vous voir&#8239;?</p>
                  <p className="intro-consigne">Écrivez n’importe quoi.</p>
                </div>
              ) : (
                <>
                  <p className="intro-bulle">{envoyee.current || '…'}</p>
                  <p className="intro-ligne intro-ligne-1">
                    <span className="text-signal">obscura ›</span> {REPONSE[0]}
                  </p>
                  <p className="intro-ligne intro-ligne-2">
                    <span className="text-signal">obscura ›</span> {REPONSE[1]}
                  </p>
                  <div className="intro-projection">
                    <p ref={annee} aria-hidden className="intro-annee">
                      2026
                    </p>
                  </div>
                </>
              )}
            </div>

            <form className="intro-saisie" onSubmit={onSubmit}>
              <label htmlFor="intro-champ" className="sr-only">
                Votre requête à l’IA Obscura : écrivez n’importe quoi
              </label>
              <input
                ref={champ}
                id="intro-champ"
                type="text"
                autoComplete="off"
                maxLength={80}
                value={texte}
                disabled={phase !== 'saisie'}
                placeholder="Demandez n’importe quoi à Obscura"
                onChange={(event) => {
                  main.current = false
                  setTexte(event.target.value)
                }}
                onKeyDown={onKeyDown}
              />
              <button type="submit" className="intro-envoyer" disabled={phase !== 'saisie'} aria-label="Envoyer la requête">
                <span aria-hidden>↵</span>
              </button>
            </form>
          </div>
          <Brouillage actif={panne} fissure={fissure} />
          <div aria-hidden className="intro-reflet" />
        </div>

        {/* Le clavier, vu d'en haut et coupé par le bas de l'écran : les touches s'allument quand on tape. */}
        <div aria-hidden className="intro-clavier">
          {RANGEES.map((rangee) => (
            <div key={rangee} className="intro-rangee">
              {[...rangee].map((lettre) => (
                <span
                  key={lettre + (touche?.id === lettre ? touche.n : '')}
                  className={`intro-touche ${touche?.id === lettre ? 'allumee' : ''}`}
                >
                  {lettre}
                </span>
              ))}
            </div>
          ))}
          <div className="intro-rangee">
            {[
              ['maj', 'large'],
              ['espace', 'espace'],
              ['effacer', 'large'],
              ['entree', 'large'],
            ].map(([id, forme]) => (
              <span
                key={id + (touche?.id === id ? touche.n : '')}
                className={`intro-touche ${forme} ${touche?.id === id ? 'allumee' : ''}`}
              >
                {id === 'entree' ? '↵' : id === 'effacer' ? '⌫' : id === 'maj' ? '⇧' : ''}
              </span>
            ))}
          </div>
        </div>
      </div>

      {phase === 'defile' && <Defile sonPermis={sonPermis} onFin={() => onFin(envoyee.current)} />}
      <button type="button" className="intro-passer etiquette" onClick={() => onFin(envoyee.current)}>
        Passer l’intro <span aria-hidden>→</span>
      </button>
      <div aria-hidden className="intro-flash" />
    </div>
  )
}
