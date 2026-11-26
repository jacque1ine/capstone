import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'

export type FloorCoverage = 'none' | 'partial' | 'mapped'

/**
 * One floor in the rail: a critical control, so 116 pt (min-h-critical).
 * The caption is the non-colour signal: "Robot", "Partial", "Mapped", "None".
 */
export function FloorButton({
  floor,
  coverage,
  selected,
  robotHere,
  onPress,
}: {
  floor: string
  coverage: FloorCoverage
  selected: boolean
  robotHere: boolean
  onPress?: () => void
}) {
  const caption = robotHere
    ? 'Robot'
    : coverage === 'mapped'
      ? 'Mapped'
      : coverage === 'partial'
        ? 'Partial'
        : 'None'

  return (
    <button
      type="button"
      className={`relative flex size-critical flex-col items-center justify-center gap-0.5 rounded-chip ${
        selected ? 'bg-floor-selected-bg' : 'bg-surface-muted'
      }`}
      aria-pressed={selected}
      aria-label={`Floor ${floor}, ${caption}${selected ? ', showing' : ''}`}
      onClick={() => {
        log('tap', { control: `floor-${floor}` })
        onPress?.()
      }}
    >
      {robotHere ? (
        <span className="absolute right-2 top-2 size-5 rounded-full border-2 border-robot-outline bg-robot" aria-hidden />
      ) : null}
      <span className={`text-[40px] font-bold leading-none ${selected ? 'text-floor-selected-text' : ''}`}>
        {floor}
      </span>
      <span
        className={`text-caption font-semibold ${
          selected ? 'text-floor-selected-caption' : 'text-text-secondary'
        }`}
      >
        {caption}
      </span>
    </button>
  )
}

/** The rail: title, the floors, then Following and the rail actions. */
export function FloorRail({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-stretch gap-gap rounded-large-panel bg-surface p-3.5 shadow-floating">
      <div className="pb-0.5 text-center text-caption font-bold uppercase tracking-[0.08em] text-text-secondary">
        Floor
      </div>
      {children}
    </div>
  )
}

export function FloorRailDivider() {
  return <div className="mx-2 my-0.5 h-px bg-divider" aria-hidden />
}

/**
 * The map follows the robot's floor on its own. Looking at another floor turns
 * Following off; tapping this turns it back on.
 */
export function FollowChip({ following, onPress }: { following: boolean; onPress?: () => void }) {
  return (
    <button
      type="button"
      className={`flex min-h-target flex-col items-center justify-center gap-0.5 rounded-chip p-2 text-caption font-bold ${
        following ? 'bg-follow-bg text-follow-text' : 'bg-surface-muted text-text-secondary'
      }`}
      aria-pressed={following}
      onClick={() => {
        log('tap', { control: 'following', following: !following })
        onPress?.()
      }}
    >
      <Icon name="following" size={22} />
      {following ? 'Following' : 'Follow'}
    </button>
  )
}

/** A small action at the foot of the rail, sized to it. */
export function RailButton({
  icon,
  label,
  id,
  onPress,
}: {
  icon: IconName
  label: string
  id?: string
  onPress?: () => void
}) {
  return (
    <button
      type="button"
      className="flex min-h-target w-critical flex-col items-center justify-center gap-1 rounded-chip bg-surface-muted px-1.5 py-2.5 text-center text-caption font-bold leading-tight active:bg-follow-bg"
      onClick={() => {
        log('tap', { control: id ?? label })
        onPress?.()
      }}
    >
      <Icon name={icon} size={24} />
      {label}
    </button>
  )
}
