import { AppShell, BarAction, BarTitle } from '../components/AppShell'
import { Icon } from '../components/Icon'
import { RadarView, radarPresenceWords } from '../components/RadarView'
import { RobotStatus } from './parts'
import type { RadarState } from '../robot/RadarFeed'
import { navigateTo } from '../state/navigation'
import { radarFeed, useRadar } from '../state/radar'
import { elapsed, useNow, useRobot, useScout } from '../state/useScout'

/**
 * The radar, live from the Raspberry Pi it is plugged into: who is in front of
 * the robot, how far away, and whether they are breathing.
 *
 * Reached from the Ready screen before a scan and from the thermal page during
 * one. It is the same frame as every other screen: STOP in its corner, the
 * status cluster, the nav bar.
 *
 * When the feed drops, the last view stays, greyed out, with its age (hard
 * rule: old data always says how old it is).
 */
export function RadarScreen() {
  const { scan } = useScout()
  const robot = useRobot()
  const radar = useRadar()
  const now = useNow()

  const lost = radar.status === 'lost'
  const dataAge = elapsed(now - (radar.receivedAt ?? now))
  // Something worth drawing: the radar has answered and its sensor is running,
  // or it did before the feed dropped.
  const hasView = radar.receivedAt !== null && radar.sensor === 'ready'

  return (
    <AppShell
      status={<RobotStatus robot={robot} />}
      // Map and Drive only exist during a scan: before one, the way out is
      // back to Ready rather than two tabs that bounce there.
      nav={scan !== null}
      action={
        <>
          <BarAction
            icon="thermal"
            label="THERMAL"
            sublabel="The cameras"
            id="radar-thermal"
            onPress={() => navigateTo('thermal')}
          />
          {scan ? null : (
            <BarAction icon="back" label="BACK" sublabel="To the start" id="radar-back" onPress={() => navigateTo('ready')} />
          )}
        </>
      }
      contextTone={lost && hasView ? 'alert' : 'surface'}
      context={
        lost && hasView ? (
          <BarTitle
            tone="alert"
            title={`RADAR FEED LOST · ${dataAge}`}
            subtitle={`View frozen ${dataAge} ago.`}
          />
        ) : (
          <BarTitle
            title="Radar"
            subtitle={hasView ? `${radarPresenceWords(radar.people)} · live` : 'Not connected'}
          />
        )
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-gap p-4">
        {hasView ? (
          <RadarView radar={radar} frozen={lost} />
        ) : (
          <NoFeed reason={noFeedReason(radar, radarFeed.source)} />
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
function noFeedReason(radar: RadarState, source: string): string {
  if (radar.status === 'connecting') return `Looking for the radar computer at ${source}`
  if (radar.status === 'live') {
    return radar.sensor === 'warming-up'
      ? 'The radar is starting up. This takes a few seconds.'
      : 'The radar computer is running but the radar is not answering. Check its USB cable.'
  }
  if (window.location.protocol === 'https:' && source.startsWith('http:')) {
    return 'This copy of the app is on a secure address and cannot reach the radar computer. Open the test build over Wi-Fi instead.'
  }
  return `Cannot reach the radar computer at ${source}. Check it is switched on and has a network connection.`
}

/** Drawn as an obviously disconnected instrument, like the thermal page. */
function NoFeed({ reason }: { reason: string }) {
  return (
    <div className="bg-grid-dark flex flex-1 items-center justify-center rounded-panel bg-camera-background p-6">
      <div className="flex max-w-xl items-center gap-3.5 rounded-panel border border-white/15 bg-white/10 px-5 py-3.5 text-white">
        <Icon name="radar" size={24} />
        <span className="flex flex-col text-caption font-semibold opacity-85">
          <strong className="text-label font-bold opacity-100">No radar feed</strong>
          {reason}
        </span>
      </div>
    </div>
  )
}
