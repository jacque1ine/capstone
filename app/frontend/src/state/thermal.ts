import { useEffect, useSyncExternalStore } from 'react'
import { THERMAL_FEED_URL } from '../config'
import { PiThermalFeed } from '../robot/PiThermalFeed'
import type { ThermalFeed, ThermalState } from '../robot/ThermalFeed'

export const thermalFeed: ThermalFeed = new PiThermalFeed(THERMAL_FEED_URL)

const holders = new WeakMap<ThermalFeed, number>()

/** Release the feed after the last screen or scan has finished using it. */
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
