import { useEffect } from 'react'
import { ReadyScreen } from './screens/ReadyScreen'
import { MapScreen } from './screens/MapScreen'
import { DriveScreen } from './screens/DriveScreen'
import { GalleryScreen } from './screens/GalleryScreen'
import { DevPanel } from './dev/DevPanel'
import { store } from './state/store'
import { useScout } from './state/useScout'
import { loggingEnabled } from './lib/log'

/** ?gallery opens the component workbench instead of the app. */
const showGallery =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('gallery')

export function App() {
  const { screen } = useScout()

  useEffect(() => {
    store.start()
    return () => store.stopStore()
  }, [])

  if (showGallery) {
    return (
      <div className="scout-root">
        <GalleryScreen />
      </div>
    )
  }

  return (
    <div className="scout-root">
      {screen === 'ready' ? <ReadyScreen /> : null}
      {screen === 'map' ? <MapScreen /> : null}
      {screen === 'drive' ? <DriveScreen /> : null}

      <div className="rotate-notice">
        <strong>Turn the iPad sideways</strong>
        <span>SCOUT works in landscape only.</span>
      </div>

      {loggingEnabled ? <DevPanel /> : null}
    </div>
  )
}
