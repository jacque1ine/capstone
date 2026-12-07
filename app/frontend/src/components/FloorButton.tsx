import type { ReactNode } from 'react'
import { Button } from './Button'
import { log } from '../lib/log'

export type FloorCoverage = 'none' | 'partial' | 'mapped'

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
      className={`relative flex size-critical shrink-0 flex-col items-center justify-center gap-0.5 rounded-chip ${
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
      <span className={`text-4xl font-bold leading-none ${selected ? 'text-floor-selected-text' : ''}`}>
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

export function RailLabel({ children }: { children: ReactNode }) {
  return (
    <div className="pb-0.5 text-center text-caption font-bold uppercase tracking-wider text-text-secondary">
      {children}
    </div>
  )
}

/**
 * The map's own controls, in the bottom bar under the right thumb. They used to
 * sit at the foot of the floor rail, but the rail is then too short for four
 * floor buttons at 116 pt on an 820 pt iPad Air.
 */
export function FollowButton({ following, onPress }: { following: boolean; onPress?: () => void }) {
  return (
    <Button
      size="bar"
      icon="following"
      label={following ? 'Following' : 'Follow robot'}
      sublabel={following ? 'Map shows its floor' : 'Back to its floor'}
      pressed={following}
      id="following"
      onPress={onPress}
    />
  )
}

export function MovedFloorsButton({ onPress }: { onPress?: () => void }) {
  return (
    <Button size="bar" icon="floors" label="Moved floors" sublabel="Pick its floor" id="robot-moved-floors" onPress={onPress} />
  )
}
