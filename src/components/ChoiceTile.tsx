import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'
import './ChoiceTile.css'

/**
 * A big label a gloved hand taps once: Home labels and floor confirmation.
 * One tap both labels and confirms (design brief, Save Home), which is what
 * keeps Save Home at 2 taps.
 *
 * A tile carries either an icon or a badge, so a set of them reads as a set of
 * choices rather than a row of empty boxes.
 */
export function ChoiceTile({
  label,
  sublabel,
  icon,
  badge,
  onPress,
}: {
  label: string
  sublabel?: string
  icon?: IconName
  /** Short glyph shown in place of an icon, e.g. the floor number. */
  badge?: string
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
      {badge ? (
        <span className="choice-badge" aria-hidden>
          {badge}
        </span>
      ) : icon ? (
        <span className="choice-icon" aria-hidden>
          <Icon name={icon} size={30} />
        </span>
      ) : null}
      <span className="choice-text">
        <span className="choice-label">{label}</span>
        {sublabel ? <span className="choice-sublabel">{sublabel}</span> : null}
      </span>
    </button>
  )
}
