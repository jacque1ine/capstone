import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorButton, FloorRail, FloorRailDivider, FollowChip } from '../components/FloorButton'
import { FloorMap } from '../components/FloorMap'
import { HoldToConfirm } from '../components/HoldToConfirm'
import { Sheet } from '../components/Sheet'
import { DataAge, Legend, RobotStatus } from './parts'
import { store } from '../state/store'
import { elapsed, clockTime, useNow, useRobot, useScout } from '../state/useScout'
import type { FloorId } from '../robot/types'
import './MapScreen.css'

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

      {/* Top-left: the scan, and END SCAN as a press-and-hold.
          When the link drops, the red banner takes this slot instead. */}
      <div className="slot slot-top-left">
        {lost ? (
          <FloatingPanel tone="alert">
            <div className="lost-banner">
              <div className="panel-title">ROBOT SIGNAL LOST · {elapsed(ageSeconds * 1000)}</div>
              <div className="panel-subtitle">Robot stopped. Map frozen at last update.</div>
            </div>
          </FloatingPanel>
        ) : (
          <FloatingPanel>
            <div className="scan-panel">
              <div>
                <div className="panel-title">
                  Scan · {elapsed(now - (scan?.startedAt ?? now))}
                </div>
                <div className="panel-subtitle">
                  Started {clockTime(scan?.startedAt ?? Date.now())}
                </div>
              </div>
              <HoldToConfirm label="END SCAN" id="end-scan" onConfirm={() => store.endScan()} />
            </div>
          </FloatingPanel>
        )}
      </div>

      <div className="slot slot-top-right">
        <RobotStatus robot={robot} />
      </div>

      {/* Left: floors. 0 taps to see the robot's floor, 1 tap to look at another. */}
      <div className="slot slot-left">
        <div className="stack">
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
          </FloorRail>
          <Button
            variant="secondary"
            size="sm"
            icon="floors"
            label="Robot moved floors"
            id="robot-moved-floors"
            onPress={() => store.openSheet('floorConfirm')}
          />
        </div>
      </div>

      {/* Bottom-left: legend, and the data age whenever the map is frozen. */}
      <div className="slot slot-bottom-left">
        <div className="stack">
          {lost ? (
            <FloatingPanel tone="alert">
              <DataAge seconds={ageSeconds} />
            </FloatingPanel>
          ) : null}
          <Legend />
        </div>
      </div>

      {/* Bottom-right: Drive, Return Home, STOP. Same place on every screen.
          STOP is in the safety layer, so a sheet's scrim never dims it. */}
      <div className="slot slot-bottom-right safety-layer">
        <div className="stack map-actions">
          <Button
            variant="primary"
            size="xl"
            icon="drive"
            label="Drive"
            sublabel="Manual control"
            disabled={lost}
            disabledReason={lost ? 'No signal' : undefined}
            id="drive"
            onPress={() => store.go('drive')}
          />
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
          <Button
            variant="stop"
            size="xl"
            icon="stop"
            label="STOP"
            id="stop"
            onPress={() => store.stopRobot()}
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
