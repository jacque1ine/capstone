import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ReadyScreen } from './screens/ReadyScreen'
import { MapScreen } from './screens/MapScreen'
import { DriveScreen } from './screens/DriveScreen'
import { GalleryScreen } from './screens/GalleryScreen'
import { StopButton } from './components/StopButton'
import { NavBar } from './components/NavBar'
import { DevPanel } from './dev/DevPanel'
import { store } from './state/store'
import { ROUTES, setNavigator } from './state/navigation'
import { useScout } from './state/useScout'
import { loggingEnabled } from './lib/log'

/**
 * The app shell.
 *
 * Two things are deliberately here rather than in any screen:
 *
 * STOP, so that it is in the same place on every screen and no screen can
 * move it, forget it or let a sheet cover it.
 *
 * The router, so the URL says which screen is showing. Hash routes, because
 * GitHub Pages would 404 on a refresh of /map.
 */
export function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  )
}

function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const { scan } = useScout()

  // The gallery is a workbench, not a screen a firefighter sees.
  const onGallery = location.pathname === ROUTES.gallery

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
        <Route path="*" element={<Navigate to={ROUTES.ready} replace />} />
      </Routes>

      {/* One STOP, same place on every screen, above the sheet scrim. */}
      {onGallery ? null : <StopButton />}

      {/* Nav bar only during a scan: before one there is nowhere to go. */}
      {onGallery || !scan ? null : <NavBar />}

      {/* Landscape only (hard rule). */}
      <div className="portrait-only absolute inset-0 z-1000 flex-col items-center justify-center gap-gap bg-surface p-10 text-center">
        <strong className="text-title font-bold">Turn the iPad sideways</strong>
        <span>SCOUT works in landscape only.</span>
      </div>

      {loggingEnabled ? <DevPanel /> : null}
    </div>
  )
}
