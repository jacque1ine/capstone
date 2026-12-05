import { AppShell, BarAction } from '../components/AppShell'
import { Button } from '../components/Button'
import { SourcePicker } from '../components/SourcePicker'
import { RobotStatus } from './parts'
import { navigateTo } from '../state/navigation'
import { store } from '../state/store'
import { clockTime, useRobot, useScout } from '../state/useScout'

/**
 * Where the app opens: the same frame as every other screen, with the stage
 * empty and one thing to do on it.
 *
 * If a scan was never ended (crash, iPad asleep, robot reboot), RESUME SCAN
 * takes the big slot and starting a new scan drops to a secondary button:
 * resuming is the 1 tap, because losing the map mid-call is the worse mistake.
 */
/** A reading the link does not report shows as a dash, never as 0%. */
function percent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}%`
}

export function ReadyScreen() {
  const { resumable } = useScout()
  const robot = useRobot()

  return (
    <AppShell
      nav={false}
      status={<RobotStatus robot={robot} />}
      context={
        <div className="min-w-0">
          <div className="truncate text-bar-title font-bold leading-tight">
            {resumable ? 'Scan not ended' : 'Robot ready'}
          </div>
          <div className="mt-0.5 truncate text-caption font-semibold text-text-secondary">
            {robot ? 'Paired · self-check passed' : 'Connecting to the robot…'}
          </div>
        </div>
      }
      action={
        <>
          {resumable ? (
            <Button
              variant="secondary"
              size="sm"
              label="Start new scan"
              sublabel="Clears the map from the scan before"
              id="start-new-scan"
              onPress={() => store.startScan()}
            />
          ) : null}
          {/* The thermal cameras can be checked before a scan starts. */}
          <BarAction
            icon="thermal"
            label="THERMAL"
            sublabel="Check the cameras"
            id="ready-thermal"
            onPress={() => navigateTo('thermal')}
          />
          {/* So can the radar. */}
          <BarAction
            icon="radar"
            label="RADAR"
            sublabel="Check for people"
            id="ready-radar"
            onPress={() => navigateTo('radar')}
          />
        </>
      }
    >
      <div className="bg-grid flex flex-1 flex-col items-center justify-center gap-2.5 px-20">
        <div className="text-5xl font-bold tracking-tight">
          {resumable ? 'Scan not ended' : 'Ready to scan'}
        </div>
        <div className="text-body font-semibold text-text-secondary">
          {robot
            ? `Robot battery ${percent(robot.robotBattery)} · thermal camera ${percent(
                robot.thermalBattery,
              )} · signal ${robot.signal}`
            : 'Connecting to the robot…'}
        </div>
        {/* Chosen before a scan, never during one: changing where the data
            comes from mid-incident would be its own hazard. */}
        <div className="mt-8">
          <SourcePicker />
        </div>

        <div className="mt-8 w-[38rem]">
          {resumable ? (
            <Button
              variant="primary"
              size="xl"
              icon="mapping"
              label="RESUME SCAN"
              sublabel={`Started ${clockTime(resumable.startedAt)} · ${resumable.floors.length} floor${
                resumable.floors.length === 1 ? '' : 's'
              }`}
              fullWidth
              id="resume-scan"
              onPress={() => store.resumeScan()}
            />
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
      </div>
    </AppShell>
  )
}
