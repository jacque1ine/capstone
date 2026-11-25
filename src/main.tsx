import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTokens } from './styles/tokens'
import { layoutVariables } from './config'
import './styles/global.css'

applyTokens()
for (const [name, value] of Object.entries(layoutVariables())) {
  document.documentElement.style.setProperty(name, value)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
