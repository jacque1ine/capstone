import { useEffect, useSyncExternalStore } from 'react'
import { THERMAL_FEED_URL } from '../config'
import { PiThermalFeed } from '../robot/PiThermalFeed'
import type { ThermalFeed, ThermalState } from '../robot/ThermalFeed'

/**
 * The one thermal feed.
 *
 * It only polls while something needs it: a screen that shows it, or a scan
 * whose heat trail records it. The Pi is on the robot's battery budget and the
 * iPad's.
 */
export const thermalFeed: ThermalFeed = new PiThermalFeed(THERMAL_FEED_URL)

const holders = new WeakMap<ThermalFeed, number>()

/**
 * Keep a feed polling until the returned function is called. Counted, so a
 * screen closing does not stop the feed a running scan still needs.
 */
export function holdThermal(feed: ThermalFeed = thermalFeed): () => void {
  const count = holders.get(feed) ?? 0
  holders.set(feed, count + 1)
  if (count === 0) feed.connect()
  let released = false
  return () => {
    if (released) return
    released = true
    const left = (holders.get(feed) ?? 1) - 1
    holders.set(feed, left)
    if (left === 0) feed.disconnect()
  }
}

export function useThermal(): ThermalState {
  useEffect(() => holdThermal(), [])
  return useSyncExternalStore(thermalFeed.subscribe, thermalFeed.getState, thermalFeed.getState)
}
