import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/app.css'
import { App } from './App'
import { layoutVariables } from './config'

// Layout geometry (not design tokens) as CSS variables: see src/config/layout.ts.
for (const [name, value] of Object.entries(layoutVariables())) {
  document.documentElement.style.setProperty(name, value)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
