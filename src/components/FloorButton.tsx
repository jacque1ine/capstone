import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { log } from '../lib/log'
import './FloorButton.css'

export type FloorCoverage = 'none' | 'partial' | 'mapped'

/**
 * One floor in the floor rail. 116 pt (critical control, specs.md §1).
 * The caption is the non-colour signal: "Robot", "Partial", "None", "Mapped".
 */
export function FloorButton({
  floor,
  coverage,
  selected,
  robotHere,
  onPress,
}: {
  /** "2", "1", "B" */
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
      className={`floor-btn${selected ? ' floor-selected' : ''}`}
      aria-pressed={selected}
      aria-label={`Floor ${floor}, ${caption}${selected ? ', showing' : ''}`}
      onClick={() => {
        log('tap', { control: `floor-${floor}` })
        onPress?.()
      }}
    >
      {robotHere ? <span className="floor-robot-dot" aria-hidden /> : null}
      <span className="floor-number">{floor}</span>
      <span className="floor-caption">{caption}</span>
    </button>
  )
}

/** The rail itself: title, the floors, then the Following chip. */
export function FloorRail({ children }: { children: ReactNode }) {
  return (
    <div className="floor-rail">
      <div className="floor-rail-title">Floor</div>
      {children}
    </div>
  )
}

export function FloorRailDivider() {
  return <div className="floor-rail-divider" aria-hidden />
}

/**
 * The map follows the robot's floor on its own. Looking at another floor turns
 * Following off; tapping this turns it back on (design brief, Map screen).
 */
export function FollowChip({
  following,
  onPress,
}: {
  following: boolean
  onPress?: () => void
}) {
  return (
    <button
      type="button"
      className={`follow-chip${following ? '' : ' follow-off'}`}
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

/** A small action at the foot of the floor rail, sized to the rail. */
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
      className="rail-btn"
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
