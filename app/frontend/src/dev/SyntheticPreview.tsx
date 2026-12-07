import { useEffect, useMemo, useState } from 'react'
import { FloorMap, heatColour } from '../components/FloorMap'
import { FeedRobotLink } from '../robot/FeedRobotLink'
import { liveFeedUrl } from '../robot/sources'

export function SyntheticPreview() {
  const url = liveFeedUrl()
  const poseTopic = import.meta.env.VITE_SYNTHETIC_POSE_TOPIC ?? '/pose'

  const link = useMemo(() => new FeedRobotLink(url, { map: '/map', pose: poseTopic }), [url, poseTopic])
  const [, setTick] = useState(0)

  useEffect(() => {
    const unsubscribe = link.subscribe(() => setTick((t) => t + 1))
    link.connect()
    // The rates readout needs a clock of its own: it changes when messages
    // stop arriving, which is exactly when nothing is calling us.
    const timer = window.setInterval(() => setTick((t) => t + 1), 500)
    return () => {
      window.clearInterval(timer)
      unsubscribe()
      link.disconnect()
    }
  }, [link])

  const robot = link.getState()
  const map = link.getMap('1')
  const grid = map?.occupancy
  const rates = link.rates()
  const connected = link.isConnected()

  return (
    <div className="flex size-full flex-col bg-map-background">
      <header className="flex h-top-bar shrink-0 items-center gap-7 border-b border-divider bg-surface px-7">
        <div className="min-w-0">
          <div className="text-bar-title font-bold leading-tight">Synthetic feed</div>
          <div className="mt-0.5 truncate text-caption font-semibold text-text-secondary">{url}</div>
        </div>

        <Reading
          label="Link"
          value={connected ? 'Connected' : 'Disconnected'}
          tone={connected ? 'ok' : 'bad'}
        />
        <Reading label="Map" value={grid ? `${grid.width} × ${grid.height} cells` : 'waiting…'} />
        <Reading label="Cell" value={grid ? `${grid.resolution.toFixed(2)} m` : '—'} />
        <Reading
          label="Covers"
          value={grid ? `${(grid.width * grid.resolution).toFixed(1)} × ${(grid.height * grid.resolution).toFixed(1)} m` : '—'}
        />
        <Reading label="Rate" value={`map ${rates.map}/s · pose ${rates.pose}/s`} />
        <Reading
          label="Pose"
          value={
            robot
              ? `${robot.pose.x.toFixed(2)}, ${robot.pose.y.toFixed(2)} m · ${Math.round(
                  (robot.pose.theta * 180) / Math.PI,
                )}°`
              : '—'
          }
        />
      </header>

      <main className="relative min-h-0 flex-1">
        {grid ? (
          <FloorMap map={map} pose={robot?.pose ?? null} home={null} />
        ) : (
          <div className="flex size-full items-center justify-center">
            <span className="rounded-chip bg-surface px-5 py-3.5 text-label font-semibold text-text-secondary shadow-floating">
              {connected
                ? 'Connected. Waiting for the first map…'
                : `No feed at ${url}. Start robot/mock/server.py, then reload.`}
            </span>
          </div>
        )}
      </main>

      <footer className="flex h-16 shrink-0 items-center gap-5 border-t border-divider bg-surface px-7 text-caption font-semibold text-text-secondary">
        <span className="flex items-center gap-2">
          <Swatch color="#FFFFFF" /> free (0)
        </span>
        <span className="flex items-center gap-2">
          <Swatch color="#1F2933" /> occupied (100)
        </span>
        <span className="flex items-center gap-2">
          <Swatch color="#EEF1F5" /> unknown (−1)
        </span>
        <span className="flex items-center gap-2">
          <Swatch color={heatColour(20)} /> robot pose, from the quaternion
        </span>
        <span className="ml-auto">
          Read-only: this feed cannot drive or stop the robot. Replay restarts on reload.
        </span>
      </footer>
    </div>
  )
}

function Reading({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: string
  tone?: 'neutral' | 'ok' | 'bad'
}) {
  return (
    <div className="flex min-w-0 flex-col whitespace-nowrap">
      <span className="text-caption font-semibold uppercase tracking-wider text-text-secondary">
        {label}
      </span>
      <span
        className={`text-label font-bold ${
          tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-stop' : 'text-text'
        }`}
      >
        {value}
      </span>
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      className="size-4 rounded border border-divider"
      style={{ background: color }}
      aria-hidden
    />
  )
}
