import { AppShell, BarAction, BarTitle } from '../components/AppShell'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloorButton, FollowChip, RailButton, RailLabel } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Sheet } from '../components/Sheet'
import { Legend, RobotStatus } from './parts'
import { store } from '../state/store'
import { clockTime, elapsed, useNow, useRobot, useScout } from '../state/useScout'
import type { FloorId } from '../robot/types'

/**
 * Home base during a scan: the map on the stage, floors in the rail, actions
 * in the bottom bar. Nothing is positioned by hand — the shell lays it out.
 *
 * Signal lost is this screen, not a page of its own: the top bar's context
 * cell turns red, the map greys out and keeps counting its age, and the
 * actions go dashed. STOP, in its own cell, is untouched.
 */
export function MapScreen() {
  const { scan, home, selectedFloor, following, sheet } = useScout()
  const robot = useRobot()
  const now = useNow()

  const lost = robot?.signal === 'lost'
  const { canDrive, label: sourceLabel } = store.capabilities()
  const ageSeconds = robot ? Math.max(0, Math.round((now - robot.lastUpdate) / 1000)) : 0
  const map = store.link.getMap(selectedFloor)
  const floors = store.link.getFloors()

  return (
    <>
      <AppShell
        contextTone={lost ? 'alert' : 'surface'}
        context={
          lost ? (
            <>
              {/* The age is in the title and counting, so there is no second
                  chip repeating it and squeezing the banner. */}
              <BarTitle
                tone="alert"
                title={`ROBOT SIGNAL LOST · ${elapsed(ageSeconds * 1000)}`}
                subtitle={`Robot stopped. Map frozen ${elapsed(ageSeconds * 1000)} ago.`}
              />
            </>
          ) : (
            <>
              <BarTitle
                title={`Scan · ${elapsed(now - (scan?.startedAt ?? now))}`}
                subtitle={`Started ${clockTime(scan?.startedAt ?? Date.now())}`}
              />
              <div className="ml-auto shrink-0">
                <HoldToConfirm label="END SCAN" id="end-scan" onConfirm={() => store.endScan()} />
              </div>
            </>
          )
        }
        status={<RobotStatus robot={robot} />}
        rail={
          <>
            <RailLabel>Floor</RailLabel>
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
            <div className="mt-auto flex flex-col gap-gap">
              <FollowChip following={following} onPress={() => store.setFollowing(!following)} />
              <RailButton
                icon="floors"
                label="Moved floors"
                id="robot-moved-floors"
                onPress={() => store.openSheet('floorConfirm')}
              />
            </div>
          </>
        }
        action={
          <BarAction
            icon="home"
            label="RETURN HOME"
            sublabel={
              !canDrive ? `${sourceLabel}: no robot` : !home ? 'Save Home first' : lost ? 'No signal' : 'Sends the robot back'
            }
            tone="home"
            disabled={!canDrive || !home || lost}
            id="return-home"
            onPress={() => store.returnHome()}
          />
        }
      >
        <div className="relative min-h-0 flex-1">
          <FloorMap
            map={map}
            pose={robot && robot.floor === selectedFloor ? robot.pose : null}
            home={home}
            state={lost ? 'frozen' : 'live'}
          />
        </div>
        {/* Docked to the foot of the stage: part of the frame, not a card. */}
        <Legend />
      </AppShell>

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
