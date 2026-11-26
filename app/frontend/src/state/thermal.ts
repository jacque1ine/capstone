import { useEffect, useSyncExternalStore } from 'react'
import { THERMAL_FEED_URL } from '../config'
import { PiThermalFeed } from '../robot/PiThermalFeed'
import type { ThermalFeed, ThermalState } from '../robot/ThermalFeed'

/**
 * The one thermal feed.
 *
 * It only polls while a screen that shows it is mounted: the Pi is on the
 * robot's battery budget and the iPad's, and nothing else needs the readings
 * yet. When the heat layer and the Drive readout are fed from here, this is
 * where that changes.
 */
export const thermalFeed: ThermalFeed = new PiThermalFeed(THERMAL_FEED_URL)

export function useThermal(): ThermalState {
  useEffect(() => {
    thermalFeed.connect()
    return () => thermalFeed.disconnect()
  }, [])
  return useSyncExternalStore(thermalFeed.subscribe, thermalFeed.getState, thermalFeed.getState)
}
