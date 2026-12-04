import { lazy, Suspense } from 'react'
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import Musee from './features/musee/Musee'
// Défi CGI : la porte de la salle des jeux. La salle elle-même est chargée en différé, à la première entrée.
import Door from './features/cgi/Door'

// Une page d'atelier, hors du parcours du visiteur : /?planche, toutes les sculptures côte à côte.
const Planche = lazy(() => import('./features/musee/scene/Planche'))
// Le défi « Casse-site » : un casse-briques dont les briques sont la page du musée. Chargé à part, après le musée.
const CasseSite = lazy(() => import('./features/casse-site/CasseSite'))
// Sa seconde expérience, ANOMALIE 2046 : le casse-briques de Marie, repris aux couleurs de Capgemini (lien du plan, #anomalie-2046).
const Anomalie = lazy(() => import('./features/anomalie/Anomalie'))

const params = new URLSearchParams(window.location.search)

export default function App() {
  const page = params.has('planche') ? (
    <Suspense fallback={null}>
      <Planche />
    </Suspense>
  ) : (
    <>
      <Musee />
      <Door />
      <Suspense fallback={null}>
        <CasseSite />
      </Suspense>
      <Suspense fallback={null}>
        <Anomalie />
      </Suspense>
    </>
  )

  return (
    // LazyMotion + m : seules les fonctions d'animation utilisées sont embarquées.
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{page}</MotionConfig>
    </LazyMotion>
  )
}
