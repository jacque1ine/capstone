import { Button } from '../components/Button'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorMap } from '../components/FloorMap'
import { RobotStatus } from './parts'
import { store } from '../state/store'
import { clockTime, useRobot, useScout } from '../state/useScout'
import './ReadyScreen.css'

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

      <div className="slot slot-top-right">
        <RobotStatus robot={robot} />
      </div>

      <div className="ready-centre">
        <FloatingPanel>
          <div className="ready-panel">
            <div className="ready-head">
              <div className="panel-title">{resumable ? 'Scan not ended' : 'Robot ready'}</div>
              <div className="panel-subtitle">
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
