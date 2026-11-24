import { Icon, type IconName } from './Icon'
import './StatusPill.css'

export type StatusTone = 'neutral' | 'ok' | 'warn' | 'bad'

/**
 * One item in the status cluster (top-right on every screen).
 * Colour is never the only signal: every tone also carries a word.
 */
export function StatusPill({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: IconName
  /** Spoken name of the item, e.g. "Robot battery". Read by VoiceOver, not shown. */
  label: string
  /** The word or number shown, e.g. "Strong", "78%", "No signal". */
  value: string
  tone?: StatusTone
}) {
  return (
    <div className={`status-pill tone-${tone}`} role="status" aria-label={`${label}: ${value}`}>
      <span className="status-icon">
        <Icon name={icon} size={24} />
      </span>
      <span className="status-value">{value}</span>
    </div>
  )
}

export function StatusCluster({ children }: { children: React.ReactNode }) {
  return <div className="status-cluster">{children}</div>
}
