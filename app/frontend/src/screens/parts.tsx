import { FloorButton, RailLabel } from '../components/FloorButton'
import { StatusCluster, StatusPill } from '../components/StatusPill'
import { heatColour } from '../components/FloorMap'
import { color } from '../styles/tokens'
import { LOW_BATTERY_PERCENT } from '../config'
import { store } from '../state/store'
import type { FloorId, RobotState } from '../robot/types'

/**
 * The status cluster, identical in the same place on every screen.
 * When the link drops, one red "No signal" item replaces the signal and
 * mapping items: text never stacks on top of other text.
 */
export function RobotStatus({ robot }: { robot: RobotState | null }) {
  if (!robot) {
    return (
      <StatusCluster>
        <StatusPill icon="warning" label="Robot" value="Connecting…" tone="warn" />
      </StatusCluster>
    )
  }

  const lost = robot.signal === 'lost'

  return (
    <StatusCluster>
      {robot.mapStatus ? (<>
        <StatusPill icon="mapping" label="Map" value={robot.mapStatus} tone={robot.mapping ? "ok" : "warn"} />
        <StatusPill icon="signal" label="Control" value={lost ? "Lost" : "Live"} tone={lost ? "bad" : "ok"} />
      </>) : lost ? (
        <StatusPill icon="warning" label="Signal" value="No signal" tone="bad" />
      ) : (
        <>
          {/* A demo always says "Live", which means nothing: its slot goes to
              the Source reading instead, and the bar keeps to four readings
              so the scan title still has room. */}
          {store.capabilities().canDrive ? (
            <StatusPill
              icon="mapping"
              label="Mapping"
              value={robot.mapping ? 'Live' : 'Paused'}
              tone={robot.mapping ? 'ok' : 'warn'}
            />
          ) : null}
          <StatusPill
            icon="signal"
            label="Signal"
            value={signalWord(robot.signal)}
            tone={robot.signal === 'strong' || robot.signal === 'ok' ? 'ok' : 'warn'}
          />
        </>
      )}
      {/* Named only when it is not a robot: a demo must never pass for one,
          and on the real thing the reading would be noise in a crowded bar. */}
      {store.capabilities().canDrive ? null : (
        <StatusPill icon="warning" label="Source" value={store.capabilities().label} tone="warn" />
      )}
      <StatusPill icon="battery" label="Robot" {...battery(robot.robotBattery)} />
      <StatusPill icon="thermal" label="Thermal" {...battery(robot.thermalBattery)} />
    </StatusCluster>
  )
}

/**
 * A battery the link does not report shows a dash, not 0%: a missing reading
 * and a flat battery must never look the same.
 */
function battery(percent: number | null): { value: string; tone: 'neutral' | 'warn' } {
  if (percent === null) return { value: '—', tone: 'neutral' }
  return {
    value: `${Math.round(percent)}%`,
    tone: percent <= LOW_BATTERY_PERCENT ? 'warn' : 'neutral',
  }
}

function signalWord(signal: RobotState['signal']): string {
  if (signal === 'strong') return 'Strong'
  if (signal === 'ok') return 'OK'
  if (signal === 'weak') return 'Weak'
  return 'No signal'
}

export function FloorPicker({ floors, selectedFloor, robotFloor }: {
  floors: readonly FloorId[]
  selectedFloor: FloorId
  robotFloor?: FloorId
}) {
  return (
    <>
      <RailLabel>Floor</RailLabel>
      {[...floors].reverse().map((floor) => (
        <FloorButton
          key={floor}
          floor={floor}
          coverage={store.link.getMap(floor)?.coverage ?? 'none'}
          selected={floor === selectedFloor}
          robotHere={robotFloor === floor}
          onPress={() => store.selectFloor(floor)}
        />
      ))}
    </>
  )
}

/** Legend, bottom-left on every screen that shows the map. */
export function Legend({
  showHeat = true,
  showHeatSeen = false,
  showPeople = false,
}: {
  showHeat?: boolean
  showHeatSeen?: boolean
  showPeople?: boolean
}) {
  return (
    <div className="flex h-11 shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-t border-divider bg-surface px-5 text-caption font-semibold text-text">
      <span className="flex items-center gap-2">
        <span
          className="size-4.5 shrink-0 rounded-full border-2"
          style={{ background: color.robot, borderColor: color.robotOutline }}
        />
        Robot
      </span>
      <span className="flex items-center gap-2">
        <span
          className="size-4.5 shrink-0 rounded-full border-2"
          style={{ background: color.home, borderColor: color.home }}
        />
        Home
      </span>
      <span className="flex items-center gap-2">
        <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
          <line x1="1" y1="7" x2="25" y2="7" stroke={color.breadcrumbs} strokeWidth="4" strokeDasharray="2 6" strokeLinecap="round" />
        </svg>
        Breadcrumbs
      </span>
      <span className="flex items-center gap-2">
        <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
          <line x1="1" y1="7" x2="25" y2="7" stroke={color.mapWall} strokeWidth="5" />
        </svg>
        Wall
      </span>
      <span className="flex items-center gap-2">
        <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
          <line x1="1" y1="7" x2="25" y2="7" stroke={color.mapWallGuessed} strokeWidth="5" strokeDasharray="6 5" />
        </svg>
        Guessed
      </span>
      <span className="flex items-center gap-2">
        <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
          <rect width="26" height="14" fill={color.mapUnexploredBase} />
          <path d="M-4 14 L14 -4 M4 14 L22 -4 M12 14 L30 -4" stroke={color.mapUnexploredHatch} strokeWidth="4" />
        </svg>
        Not explored
      </span>
      {showHeat ? (
        <span className="flex items-center gap-2">
          <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
            {color.heatScale.map((c, i) => (
              <rect key={c} x={(i * 26) / color.heatScale.length} width={26 / color.heatScale.length} height="14" fill={c} />
            ))}
          </svg>
          Heat
        </span>
      ) : null}
      {showHeatSeen ? (
        <span className="flex items-center gap-2">
          <svg className="h-3.5 w-[26px] shrink-0" viewBox="0 0 26 14" aria-hidden>
            <path d="M2 7 L24 1 A 22 22 0 0 1 24 13 Z" fill={color.heatScale[Math.floor(color.heatScale.length / 2)]} stroke={color.mapWall} strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          Heat seen this way
        </span>
      ) : null}
      {showPeople ? (
        <span className="flex items-center gap-2">
          <svg className="size-4.5 shrink-0" viewBox="0 0 18 18" aria-hidden>
            <circle cx="9" cy="9" r="7.5" fill={color.surface} stroke={color.text} strokeWidth="2" />
            <circle cx="9" cy="6.5" r="2" fill={color.text} />
            <path d="M5.5 13 v-1 a3.5 3 0 0 1 7 0 v1 Z" fill={color.text} />
          </svg>
          Person
        </span>
      ) : null}
    </div>
  )
}

/** Temperature readout on the Drive screen: the hottest spot in view. */
export function TempReadout({ temp }: { temp: number }) {
  return (
    <div className="inline-flex shrink-0 items-center gap-3.5">
      <span
        className="size-5.5 rounded-md border-2 border-robot-outline"
        style={{ background: heatColour(temp) }}
        aria-hidden
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-bar-title font-bold leading-tight">{Math.round(temp)}°C</span>
        <span className="whitespace-nowrap text-caption font-semibold text-text-secondary">Hottest in view</span>
      </span>
    </div>
  )
}
