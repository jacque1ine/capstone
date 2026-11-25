import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// global.css first, so a screen's own stylesheet can override the shared slot
// positions rather than being overridden by whichever file imported last.
import './styles/global.css'
import { App } from './App'
import { applyTokens } from './styles/tokens'
import { layoutVariables } from './config'

applyTokens()
for (const [name, value] of Object.entries(layoutVariables())) {
  document.documentElement.style.setProperty(name, value)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
