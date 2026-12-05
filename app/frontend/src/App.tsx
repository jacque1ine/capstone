import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { ReadyScreen } from './screens/ReadyScreen'
import { MapScreen } from './screens/MapScreen'
import { DriveScreen } from './screens/DriveScreen'
import { GalleryScreen } from './screens/GalleryScreen'
import { ThermalScreen } from './screens/ThermalScreen'
import { RadarScreen } from './screens/RadarScreen'
import { SyntheticPreview } from './dev/SyntheticPreview'
import { DevPanel } from './dev/DevPanel'
import { store } from './state/store'
import { ROUTES, setNavigator } from './state/navigation'
import { useScout } from './state/useScout'
import { loggingEnabled } from './lib/log'

/**
 * The app shell.
 *
 * The router lives here, so the URL says which screen is showing. Hash
 * routes, because GitHub Pages would 404 on a refresh of /map.
 *
 * Every screen lays itself out in AppShell, which is where STOP, the status
 * cluster, the rail and the nav bar are drawn: one frame, one place for each
 * of them, and no screen able to move them.
 */
/**
 * ?synthetic opens the robot feed's integration check instead of the app
 * (robot/README.md). Test builds only: it is not something a firefighter can
 * reach, and it cannot stop a robot.
 */
const showSynthetic =
  loggingEnabled &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('synthetic')

export function App() {
  if (showSynthetic) return <SyntheticPreview />

  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  )
}

function AppShell() {
  const navigate = useNavigate()
  const { scan } = useScout()

  useEffect(() => {
    store.start()
    return () => store.stopStore()
  }, [])

  // The store changes screens by changing the URL.
  useEffect(() => {
    setNavigator((path) => navigate(path))
    return () => setNavigator(null)
  }, [navigate])

  return (
    <div className="relative size-full overflow-hidden bg-map-background">
      <Routes>
        {/* A scan is ended by holding END SCAN, never by navigating. With one
            running, Ready would claim the robot is idle, so it redirects. */}
        <Route
          path={ROUTES.ready}
          element={scan ? <Navigate to={ROUTES.map} replace /> : <ReadyScreen />}
        />
        {/* Deep-linking into a scan that is not running lands on Ready
            rather than on an empty map. */}
        <Route
          path={ROUTES.map}
          element={scan ? <MapScreen /> : <Navigate to={ROUTES.ready} replace />}
        />
        <Route
          path={ROUTES.drive}
          element={scan ? <DriveScreen /> : <Navigate to={ROUTES.ready} replace />}
        />
        <Route path={ROUTES.gallery} element={<GalleryScreen />} />
        {/* Not tied to a scan: the thermal feed can be checked before one starts. */}
        <Route path={ROUTES.thermal} element={<ThermalScreen />} />
        {/* Nor is the radar: it can be checked before a scan too. */}
        <Route path={ROUTES.radar} element={<RadarScreen />} />
        <Route path="*" element={<Navigate to={ROUTES.ready} replace />} />
      </Routes>

      {/* Landscape only (hard rule). */}
      <div className="portrait-only absolute inset-0 z-1000 flex-col items-center justify-center gap-gap bg-surface p-10 text-center">
        <strong className="text-title font-bold">Turn the iPad sideways</strong>
        <span>SCOUT works in landscape only.</span>
      </div>

      {loggingEnabled ? <DevPanel /> : null}
    </div>
  )
}
