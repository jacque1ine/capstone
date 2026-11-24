import type { ReactNode } from 'react'
import './FloatingPanel.css'

/** White panel floating over the map: rounded, soft shadow (tokens: radius.panel, shadow.floating). */
export function FloatingPanel({
  children,
  tone = 'surface',
  padded = true,
  className = '',
}: {
  children: ReactNode
  tone?: 'surface' | 'alert'
  padded?: boolean
  className?: string
}) {
  return (
    <div
      className={`panel panel-${tone}${padded ? ' panel-padded' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  )
}
