import type { ReactNode } from 'react'

/** White panel floating over the map (Direction A): radius and shadow from the tokens. */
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
      className={[
        'rounded-large-panel shadow-floating',
        // Red is STOP and danger only: the alert tone is the signal-lost banner.
        tone === 'alert' ? 'bg-stop text-on-stop' : 'bg-surface text-text',
        padded ? 'px-5 py-panel-padding' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}

/** The title and subtitle used inside panels, so both read the same everywhere. */
export function PanelTitle({ children }: { children: ReactNode }) {
  return <div className="text-title font-bold leading-tight">{children}</div>
}

export function PanelSubtitle({ tone = 'surface', children }: { tone?: 'surface' | 'alert'; children: ReactNode }) {
  return (
    <div
      className={`mt-1 text-label font-semibold ${
        tone === 'alert' ? 'text-on-stop opacity-95' : 'text-text-secondary'
      }`}
    >
      {children}
    </div>
  )
}
