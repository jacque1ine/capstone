import { useEffect, useSyncExternalStore } from 'react'
import { RADAR_FEED_URL } from '../config'
import { PiRadarFeed } from '../robot/PiRadarFeed'
import type { RadarFeed, RadarState } from '../robot/RadarFeed'

/**
 * The one radar feed.
 *
 * Like the thermal feed, it only polls while a screen that shows it is
 * mounted: the Pi is on the robot's battery budget and the iPad's.
 */
export const radarFeed: RadarFeed = new PiRadarFeed(RADAR_FEED_URL)

export function useRadar(): RadarState {
  useEffect(() => {
    radarFeed.connect()
    return () => radarFeed.disconnect()
  }, [])
  return useSyncExternalStore(radarFeed.subscribe, radarFeed.getState, radarFeed.getState)
}
