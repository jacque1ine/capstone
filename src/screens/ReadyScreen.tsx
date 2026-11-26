import { Button } from '../components/Button'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorMap } from '../components/FloorMap'
import { RobotStatus } from './parts'
import { store } from '../state/store'
import { clockTime, useRobot, useScout } from '../state/useScout'

/**
 * Where the app opens. Grid background, no map yet.
 *
 * If a scan was never ended (crash, iPad asleep, robot reboot), RESUME SCAN
 * takes the top slot and starting a new scan drops to a secondary button:
 * resuming is the 1 tap, because losing the map mid-call is the worse mistake.
 */
export function ReadyScreen() {
  const { resumable } = useScout()
  const robot = useRobot()

  const selfCheck = robot ? 'Self-check passed' : 'Checking…'

  return (
    <>
      <FloorMap map={null} pose={null} home={null} />

      <div className="absolute right-screen-inset top-screen-inset z-10">
        <RobotStatus robot={robot} />
      </div>

      <div className="absolute inset-0 z-10 flex items-center justify-center">
        <FloatingPanel>
          <div className="flex w-[560px] flex-col gap-[18px] p-2">
            <div className="text-left">
              <div className="text-title font-bold leading-tight">{resumable ? 'Scan not ended' : 'Robot ready'}</div>
              <div className="mt-1 text-label font-semibold text-text-secondary">
                {robot
                  ? `Battery ${Math.round(robot.robotBattery)}% · Thermal ${Math.round(robot.thermalBattery)}% · Signal ${robot.signal === 'strong' ? 'strong' : robot.signal} · ${selfCheck}`
                  : 'Connecting to the robot…'}
              </div>
            </div>

            {resumable ? (
              <>
                <Button
                  variant="primary"
                  size="xl"
                  icon="mapping"
                  label="RESUME SCAN"
                  sublabel={`Started ${clockTime(resumable.startedAt)} · ${resumable.floors.length} floor${resumable.floors.length === 1 ? '' : 's'}`}
                  fullWidth
                  id="resume-scan"
                  onPress={() => store.resumeScan()}
                />
                <Button
                  variant="secondary"
                  size="md"
                  label="Start new scan"
                  sublabel="Clears the map from the scan before"
                  fullWidth
                  id="start-new-scan"
                  onPress={() => store.startScan()}
                />
              </>
            ) : (
              <Button
                variant="primary"
                size="xl"
                icon="mapping"
                label="START SCAN"
                fullWidth
                id="start-scan"
                onPress={() => store.startScan()}
              />
            )}
          </div>
        </FloatingPanel>
      </div>
    </>
  )
}
