import { AppShell, BarAction, BarTitle } from '../components/AppShell'
import { Icon } from '../components/Icon'
import { ThermalCameraView } from '../components/ThermalCameraView'
import { RobotStatus } from './parts'
import { navigateTo } from '../state/navigation'
import { thermalFeed, useThermal } from '../state/thermal'
import { elapsed, useNow, useRobot, useScout } from '../state/useScout'

/**
 * The thermal cameras, live from the Raspberry Pi they are plugged into.
 *
 * Reached from the camera view on Drive during a scan and from the Ready
 * screen before one, so the feed can be checked without a scan running. It is the same
 * frame as every other screen: STOP in its corner, the status cluster, the
 * nav bar.
 *
 * When the feed drops, the last pictures stay, greyed out, with their age
 * (hard rule: old data always says how old it is).
 */
export function ThermalScreen() {
  const { scan } = useScout()
  const robot = useRobot()
  const thermal = useThermal()
  const now = useNow()

  const lost = thermal.status === 'lost'
  const dataAge = elapsed(now - (thermal.receivedAt ?? now))
  const count = thermal.cameras.length

  return (
    <AppShell
      status={<RobotStatus robot={robot} />}
      // Map and Drive only exist during a scan: before one, the way out is
      // back to Ready rather than two tabs that bounce there.
      nav={scan !== null}
      action={
        <>
          {/* The other sensor on the robot. During a scan this is the way to it. */}
          <BarAction
            icon="radar"
            label="RADAR"
            sublabel="Check for people"
            id="thermal-radar"
            onPress={() => navigateTo('radar')}
          />
          {scan ? null : (
            <BarAction icon="back" label="BACK" sublabel="To the start" id="thermal-back" onPress={() => navigateTo('ready')} />
          )}
        </>
      }
      contextTone={lost && count > 0 ? 'alert' : 'surface'}
      context={
        lost && count > 0 ? (
          <BarTitle
            tone="alert"
            title={`THERMAL FEED LOST · ${dataAge}`}
            subtitle={`Pictures frozen ${dataAge} ago.`}
          />
        ) : (
          <BarTitle
            title="Thermal cameras"
            subtitle={count === 0 ? 'None connected' : `${count} connected · live`}
          />
        )
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-gap overflow-y-auto p-4">
        {count === 0 ? (
          <NoFeed reason={noFeedReason(thermal.status, thermalFeed.source)} />
        ) : (
          thermal.cameras.map((camera) => (
            <ThermalCameraView
              key={camera.serial}
              camera={camera}
              thermalUrl={thermalFeed.pictureUrl(camera.serial, 'thermal')}
              visibleUrl={thermalFeed.pictureUrl(camera.serial, 'visible')}
              tick={thermal.receivedAt ?? 0}
              frozen={lost}
            />
          ))
        )}
      </div>
    </AppShell>
  )
}

/**
 * Why there is nothing to show, in words the crew can act on. A secure page
 * cannot load anything from a plain-HTTP address, which is the case for the
 * build on GitHub Pages: say so rather than look broken.
 */
function noFeedReason(status: string, source: string): string {
  if (status === 'connecting') return `Looking for the camera computer at ${source}`
  if (status === 'live') return 'The camera computer is running but no camera is plugged in or switched on'
  if (window.location.protocol === 'https:' && source.startsWith('http:')) {
    return 'This copy of the app is on a secure address and cannot reach the camera computer. Open the test build over Wi-Fi instead.'
  }
  return `Cannot reach the camera computer at ${source}. Check it is switched on and has a network connection.`
}

/** Drawn as an obviously disconnected instrument, like the Drive camera view. */
function NoFeed({ reason }: { reason: string }) {
  return (
    <div className="bg-grid-dark flex flex-1 items-center justify-center rounded-panel bg-camera-background p-6">
      <div className="flex max-w-xl items-center gap-3.5 rounded-panel border border-white/15 bg-white/10 px-5 py-3.5 text-white">
        <Icon name="thermal" size={24} />
        <span className="flex flex-col text-caption font-semibold opacity-85">
          <strong className="text-label font-bold opacity-100">No thermal feed</strong>
          {reason}
        </span>
      </div>
    </div>
  )
}
