import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorButton, FloorRail, FloorRailDivider, FollowChip, RailButton } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Sheet } from '../components/Sheet'
import { DataAge, Legend, RobotStatus } from './parts'
import { store } from '../state/store'
import { elapsed, clockTime, useNow, useRobot, useScout } from '../state/useScout'
import type { FloorId } from '../robot/types'

/**
 * Home base during a scan. Direction A: the map fills the screen and
 * everything floats above it, in the same place on every screen.
 *
 * The signal-lost state is this screen, not a separate page: the banner
 * replaces the scan panel, the map greys out and keeps counting its age, and
 * Drive and Return Home go dashed-disabled. STOP stays live.
 */
export function MapScreen() {
  const { scan, home, selectedFloor, following, sheet } = useScout()
  const robot = useRobot()
  const now = useNow()

  const lost = robot?.signal === 'lost'
  const ageSeconds = robot ? Math.max(0, Math.round((now - robot.lastUpdate) / 1000)) : 0
  const map = store.link.getMap(selectedFloor)
  const floors = store.link.getFloors()

  return (
    <>
      <FloorMap
        map={map}
        pose={robot && robot.floor === selectedFloor ? robot.pose : null}
        home={home}
        state={lost ? 'frozen' : 'live'}
      />

      {/* The top band, right of STOP's corner: the scan and END SCAN on the
          left, the status cluster on the right, in one row so neither can
          ever land on the other. */}
      <div className="pointer-events-none absolute right-screen-inset top-screen-inset z-15 flex items-start justify-between gap-gap [&>*]:pointer-events-auto"
        style={{ left: 'calc(var(--layout-stop-zone-width) + var(--spacing-gap))' }}
      >
        <div className="flex min-w-0 shrink flex-col items-start gap-gap">
        {lost ? (
          <FloatingPanel tone="alert">
            <div>
              <div className="text-[25px] font-bold leading-tight">ROBOT SIGNAL LOST · {elapsed(ageSeconds * 1000)}</div>
              <div className="mt-1 text-label font-semibold text-on-stop opacity-95">
                Robot stopped. Map frozen at last update.
              </div>
            </div>
          </FloatingPanel>
        ) : (
          <FloatingPanel>
            <div className="flex items-center gap-4 whitespace-nowrap">
              <div className="flex-1">
                <div className="text-[25px] font-bold leading-tight">
                  Scan · {elapsed(now - (scan?.startedAt ?? now))}
                </div>
                <div className="mt-1 text-label font-semibold text-text-secondary">
                  Started {clockTime(scan?.startedAt ?? Date.now())}
                </div>
              </div>
              <HoldToConfirm label="END SCAN" id="end-scan" onConfirm={() => store.endScan()} />
            </div>
          </FloatingPanel>
        )}

        {/* How old the frozen map is, kept with the banner that froze it. */}
        {lost ? (
            <FloatingPanel tone="alert">
              <DataAge seconds={ageSeconds} />
            </FloatingPanel>
          ) : null}
        </div>

        <RobotStatus robot={robot} />
      </div>

      {/* Floors, down the left edge, starting below STOP's zone. */}
      {/* Floors, down the left edge, starting below STOP's zone. */}
      <div
        className="absolute left-screen-inset z-20 flex flex-col items-start gap-gap"
        style={{
          top: 'var(--layout-stop-zone-height)',
          bottom: 'calc(var(--spacing-screen-inset) + var(--layout-nav-height) + 40px)',
        }}
      >
        <div className="my-auto flex flex-col items-stretch gap-gap">
          <FloorRail>
            {[...floors].reverse().map((floor) => (
              <FloorButton
                key={floor}
                floor={floor}
                coverage={store.link.getMap(floor)?.coverage ?? 'none'}
                selected={floor === selectedFloor}
                robotHere={robot?.floor === floor}
                onPress={() => store.selectFloor(floor)}
              />
            ))}
            <FloorRailDivider />
            <FollowChip following={following} onPress={() => store.setFollowing(!following)} />
            {/* Lives in the rail, with the floors it is about, so it cannot
                collide with the legend on a shorter screen. */}
            <RailButton
              icon="floors"
              label="Moved floors"
              id="robot-moved-floors"
              onPress={() => store.openSheet('floorConfirm')}
            />
          </FloorRail>
        </div>
      </div>

      {/* Bottom-left: the legend. */}
      <div
        className="absolute z-10 max-w-[calc(100%-var(--layout-rail-width)-300px-var(--spacing-screen-inset)*4)]"
        style={{
          left: 'calc(var(--spacing-screen-inset) * 2 + var(--layout-rail-width))',
          bottom: 'calc(var(--spacing-screen-inset) + var(--layout-nav-height) + var(--spacing-gap) * 2)',
        }}
      >
        <Legend />
      </div>

      {/* Bottom-right: Return Home. Drive is one of the nav bar's two
          destinations, so it is not duplicated here. */}
      <div className="absolute bottom-screen-inset right-screen-inset z-20">
        <div className="flex w-[300px] flex-col items-stretch gap-gap">
          <Button
            variant="home"
            size="lg"
            icon="home"
            label="Return Home"
            disabled={!home || lost}
            disabledReason={!home ? 'Save Home first' : lost ? 'No signal' : undefined}
            id="return-home"
            onPress={() => store.returnHome()}
          />
        </div>
      </div>

      <FloorConfirmSheet floors={floors} open={sheet === 'floorConfirm'} />
    </>
  )
}

/**
 * Crews carry the robot between floors, so it is set down without knowing
 * where it is. One tap says which floor (decisions log, 2026-11-25).
 */
export function FloorConfirmSheet({ floors, open }: { floors: FloorId[]; open: boolean }) {
  return (
    <Sheet
      open={open}
      onClose={() => store.closeSheet()}
      title="Which floor is the robot on?"
      description="The robot was carried, so it does not know. Tap the floor it is standing on now."
      position="centre"
      footer={
        <Button variant="secondary" size="sm" label="Cancel" id="floor-cancel" onPress={() => store.closeSheet()} />
      }
    >
      {[...floors].reverse().map((floor) => (
        <ChoiceTile
          key={floor}
          badge={floor}
          label={floor === 'B' ? 'Basement' : `Floor ${floor}`}
          sublabel={store.link.getMap(floor)?.coverage === 'none' ? 'Not mapped yet' : 'Already mapped'}
          onPress={() => store.confirmRobotFloor(floor)}
        />
      ))}
    </Sheet>
  )
}
