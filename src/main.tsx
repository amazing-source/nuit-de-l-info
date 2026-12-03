import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
// Police du musée, servie par le site lui-même : aucune requête vers un tiers.
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/fraunces/opsz-italic.css'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
