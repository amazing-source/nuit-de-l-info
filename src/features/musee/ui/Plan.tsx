import { useEffect, useRef, type ReactNode } from 'react'
import { useQuality } from '../../../lib/quality'
import { THEMES, type Theme } from '../data/pieces'
import { PRESENT, STOPS, typo } from '../data/stops'
import { allerA } from '../trajet'
import { useVisit } from '../state'
import { useDoor } from '../../cgi/entrance'


const QUALITE = { low: 'sobre', medium: 'moyenne', high: 'haute' } as const

// Le plan : toutes les salles, la visite guidée et les réglages, dans une boîte de dialogue native
// (focus piégé et touche Échap gérés par le navigateur).
export default function Plan() {
  const ouvert = useVisit((s) => s.plan)
  const setPlan = useVisit((s) => s.setPlan)
  const active = useVisit((s) => s.active)
  const etat = useVisit((s) => s.etat)
  const nettete = useVisit((s) => s.nettete)
  const visite = useVisit((s) => s.visite)
  const setVisite = useVisit((s) => s.setVisite)
  const demarrerVisite = useVisit((s) => s.demarrerVisite)
  const arreterVisite = useVisit((s) => s.arreterVisite)
  const sansChrono = useVisit((s) => s.sansChrono)
  const toggleSansChrono = useVisit((s) => s.toggleSansChrono)
  const son = useVisit((s) => s.son)
  const toggleSon = useVisit((s) => s.toggleSon)
  const paused = useQuality((s) => s.paused)
  const togglePaused = useQuality((s) => s.togglePaused)
  const tier = useQuality((s) => s.tier)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (ouvert && !el.open) {
      el.showModal()
      // Les voix de synthèse se chargent en différé : on les demande dès l'ouverture du plan.
      window.speechSynthesis?.getVoices()
    }
    if (!ouvert && el.open) el.close()
  }, [ouvert])

  const aller = (index: number) => {
    setPlan(false)
    allerA(index)
  }

  const entree = (index: number, texte: ReactNode, note?: ReactNode) => (
    <li key={index}>
      <button
        type="button"
        onClick={() => aller(index)}
        aria-current={index === active ? 'location' : undefined}
        className="group flex w-full items-baseline justify-between gap-4 py-2 text-left hover:text-signal aria-[current]:text-signal"
      >
        <span>{texte}</span>
        {note && <span className="etiquette shrink-0 text-paper/50 group-hover:text-signal">{note}</span>}
      </button>
    </li>
  )

  const pieces = (debut: number, fin: number) =>
    STOPS.map((stop, index) => {
      if (stop.kind !== 'piece' || index < debut || index > fin) return null
      const p = stop.piece
      const e = etat[p.id]
      const note = p.kind === 'archive' ? THEMES[p.theme] : e === 'ancre' ? 'ancré' : e === 'efface' ? 'effacé' : `${Math.round(nettete[p.id] * 100)} %`
      return entree(
        index,
        <>
          <span className="mr-3 font-display tabular-nums">{p.year}</span>
          {typo(p.title)}
        </>,
        note,
      )
    })

  return (
    <dialog
      ref={dialog}
      data-lenis-prevent
      aria-labelledby="plan-titre"
      onClose={() => setPlan(false)}
      // Un clic sur le fond (le <dialog> lui-même, hors du panneau) ferme le plan.
      onClick={(event) => {
        if (event.target === dialog.current) setPlan(false)
      }}
      className="plan"
    >
      <div className="flex min-h-full flex-col gap-8 p-6 wide:p-9">
        <div className="flex items-center justify-between">
          <h2 id="plan-titre" className="font-display text-3xl italic">
            Plan du musée
          </h2>
          <button type="button" onClick={() => setPlan(false)} className="bouton-barre">
            Fermer
          </button>
        </div>

        <nav aria-label="Salles du musée" className="space-y-5">
          <ol>{entree(0, 'Entrée')}</ol>
          <div>
            <p className="etiquette text-paper/50">Aile I · Exposition permanente · réel</p>
            <ol className="mt-1">{pieces(1, PRESENT - 1)}</ol>
          </div>
          <ol>{entree(PRESENT, <><span className="mr-3 font-display tabular-nums">2026</span>Vous êtes ici</>)}</ol>
          <div>
            <p className="etiquette text-paper/50">Aile II · Exposition éphémère · souvenirs du futur</p>
            <ol className="mt-1">{pieces(PRESENT + 1, STOPS.length - 2)}</ol>
          </div>
          <ol>{entree(STOPS.length - 1, 'Sortie : ce que vous rapportez')}</ol>
        </nav>

        <section aria-labelledby="plan-visite" className="space-y-3 border-t border-paper/15 pt-6">
          <h3 id="plan-visite" className="etiquette text-paper/50">
            Visite guidée
          </h3>
          <label className="flex items-center justify-between gap-4">
            <span>Parcours</span>
            <select
              value={visite.theme}
              onChange={(event) => setVisite({ theme: event.target.value as Theme | 'tout' })}
              className="rounded-md border border-paper/25 bg-ink px-3 py-2"
            >
              <option value="tout">Toute la galerie</option>
              {Object.entries(THEMES).map(([cle, nom]) => (
                <option key={cle} value={cle}>
                  {nom}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>Lire les cartels à voix haute</span>
            <input
              type="checkbox"
              checked={visite.voix}
              onChange={(event) => setVisite({ voix: event.target.checked })}
              className="size-5 accent-signal"
            />
          </label>
          <button type="button" onClick={visite.enCours ? arreterVisite : demarrerVisite} className="bouton-ancrer mt-1">
            {visite.enCours ? 'Arrêter la visite guidée' : 'Démarrer la visite guidée'}
          </button>
          <p className="text-sm text-paper/55">L'embarcation avance seule, sans chrono. Appuyez sur Échap ou sur une flèche pour reprendre la main.</p>
        </section>

        <section aria-labelledby="plan-reglages" className="space-y-3 border-t border-paper/15 pt-6">
          <h3 id="plan-reglages" className="etiquette text-paper/50">
            Réglages
          </h3>
          <Reglage nom="Visiter sans chrono (rien ne s'efface)" actif={sansChrono} onChange={toggleSansChrono} />
          <Reglage nom="Mettre en pause les animations et le temps" actif={paused} onChange={togglePaused} />
          <Reglage nom="Son" actif={son} onChange={toggleSon} />
          <p className="text-sm text-paper/55">
            {/* Défi CGI : la salle des jeux, où chaque carte gardée adapte tout le musée. */}
            <a
              href="?salle"
              onClick={(event) => {
                event.preventDefault()
                setPlan(false)
                useDoor.getState().enter()
              }}
              className="underline underline-offset-4 hover:text-paper"
            >
              Salle des jeux : adapter le musée à votre façon de visiter
            </a>
          </p>
          <p className="text-sm text-paper/55">
            <a href="?texte" className="underline underline-offset-4 hover:text-paper">
              Version texte du musée (sans 3D, sans chrono)
            </a>
          </p>
          <p className="text-sm text-paper/55">
            Une IA peut visiter ce musée :{' '}
            <a
              href="https://github.com/amazing-source/nuit-de-l-info/blob/main/docs/MCP.md"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-paper"
            >
              y brancher un assistant (serveur MCP)
            </a>
          </p>
          <p className="text-sm text-paper/55">
            Envie de tout casser&nbsp;?{' '}
            <a href="#casse-site" className="underline underline-offset-4 hover:text-paper">
              Jouer au casse-site&nbsp;: cette page devient les briques
            </a>
          </p>
          <p className="text-sm text-paper/55">
            Ou l'inverse&nbsp;:{' '}
            <a href="#anomalie-2046" className="underline underline-offset-4 hover:text-paper">
              ANOMALIE 2046, cassez la corruption pour rendre leurs mots aux cartels
            </a>
          </p>
          <p className="text-sm text-paper/55">
            Qualité d'affichage : {QUALITE[tier]}.{' '}
            {tier !== 'low' && (
              <a href="?tier=low" className="underline underline-offset-4 hover:text-paper">
                Passer en mode sobre
              </a>
            )}
          </p>
        </section>
      </div>
    </dialog>
  )
}

function Reglage({ nom, actif, onChange }: { nom: string; actif: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>{nom}</span>
      <input type="checkbox" checked={actif} onChange={onChange} className="size-5 accent-signal" />
    </label>
  )
}
