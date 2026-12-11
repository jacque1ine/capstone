import { AppShell } from '../components/AppShell'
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
              size="bar"
              label="Start new scan"
              sublabel="Clears the map from the scan before"
              id="start-new-scan"
              onPress={() => store.startScan()}
            />
          ) : null}
          {/* The thermal cameras can be checked before a scan starts. */}
          <Button
            size="bar"
            icon="thermal"
            label="THERMAL"
            sublabel="Check the cameras"
            id="ready-thermal"
            onPress={() => navigateTo('thermal')}
          />
        </>
      }
    >
      <div className="bg-grid flex min-h-0 flex-1 flex-col overflow-y-auto px-screen-inset py-4">
        <div className="mx-auto my-auto flex w-full max-w-[72rem] flex-col items-center gap-[clamp(0.75rem,2.5dvh,1.75rem)]">
          <h1 className="text-center text-[clamp(2rem,3.5vw,3rem)] leading-tight font-bold tracking-tight">
            {resumable ? 'Scan not ended' : 'Ready to scan'}
          </h1>
          <SourcePicker />
          <div className="w-full max-w-[38rem]">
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
      </div>
    </AppShell>
  )
}
