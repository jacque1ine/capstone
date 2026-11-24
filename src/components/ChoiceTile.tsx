import { log } from '../lib/log'
import './ChoiceTile.css'

/**
 * A big label a gloved hand taps once: Home labels and floor confirmation.
 * Label and confirm are the same tap (design brief, Save Home).
 */
export function ChoiceTile({
  label,
  sublabel,
  onPress,
}: {
  label: string
  sublabel?: string
  onPress?: () => void
}) {
  return (
    <button
      type="button"
      className="choice-tile"
      onClick={() => {
        log('tap', { control: `choice-${label}` })
        onPress?.()
      }}
    >
      <span className="choice-label">{label}</span>
      {sublabel ? <span className="choice-sublabel">{sublabel}</span> : null}
    </button>
  )
}
