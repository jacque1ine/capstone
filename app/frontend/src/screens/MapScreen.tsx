import { AppShell, BarTitle } from '../components/AppShell'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FollowChip, RailButton } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Sheet } from '../components/Sheet'
import { FloorPicker, Legend, RobotStatus } from './parts'
import { store } from '../state/store'
import { clockTime, elapsed, useNow, useRobot, useScout } from '../state/useScout'
import type { FloorId } from '../robot/types'

export function MapScreen() {
  const { scan, home, selectedFloor, following, sheet } = useScout()
  const robot = useRobot()
  const now = useNow()

  const lost = robot?.signal === 'lost'
  const { canDrive, label: sourceLabel } = store.capabilities()
  const dataAge = elapsed(now - (robot?.lastUpdate ?? now))
  const map = store.mapFor(selectedFloor)
  const floors = store.link.getFloors()

  return (
    <>
      <AppShell
        contextTone={lost ? 'alert' : 'surface'}
        context={
          lost ? (
            <BarTitle
              tone="alert"
              title={`ROBOT SIGNAL LOST · ${dataAge}`}
              subtitle={`Robot stopped. Map frozen ${dataAge} ago.`}
            />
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
            <FloorPicker floors={floors} selectedFloor={selectedFloor} robotFloor={robot?.floor} />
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
          <Button
            size="bar"
            icon="home"
            label="RETURN HOME"
            sublabel={
              !canDrive ? `${sourceLabel}: no robot` : !home ? 'Save Home first' : lost ? 'No signal' : 'Sends the robot back'
            }
            variant="home"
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
        <Legend showHeatSeen={map?.heat.some((h) => h.kind === 'seen') ?? false} />
      </AppShell>

      <FloorConfirmSheet floors={floors} open={sheet === 'floorConfirm'} />
    </>
  )
}

/** The crew confirms the new floor after carrying the robot. */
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
