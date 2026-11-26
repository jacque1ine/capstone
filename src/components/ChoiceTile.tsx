import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'

/**
 * A big label a gloved hand taps once: Home labels and floor confirmation.
 * One tap both labels and confirms, which is what keeps Save Home at 2 taps.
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
  /** Short glyph in place of an icon, e.g. the floor number. */
  badge?: string
  onPress?: () => void
}) {
  return (
    <button
      type="button"
      className="flex min-h-critical items-center gap-4 rounded-button border-2 border-transparent bg-surface-muted px-[22px] py-[18px] text-left transition-colors duration-75 hover:border-divider active:border-primary active:bg-follow-bg"
      onClick={() => {
        log('tap', { control: `choice-${label}` })
        onPress?.()
      }}
    >
      {badge ? (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-chip border-2 border-divider bg-surface text-[26px] font-bold" aria-hidden>
          {badge}
        </span>
      ) : icon ? (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-chip border-2 border-divider bg-surface text-home" aria-hidden>
          <Icon name={icon} size={30} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-button font-bold">{label}</span>
        {sublabel ? <span className="text-caption font-semibold text-text-secondary">{sublabel}</span> : null}
      </span>
    </button>
  )
}
