import { useEffect, useRef, useSyncExternalStore } from 'react'
import { RADAR_FEED_URL } from '../config'
import { PiRadarFeed } from '../robot/PiRadarFeed'
import type { RadarFeed, RadarPerson, RadarState } from '../robot/RadarFeed'
import { Stillness, usableRadarPeople } from '../robot/presence'
import type { Pose } from '../robot/types'

/**
 * The one radar feed.
 *
 * Like the thermal feed, it only polls while a screen that uses it is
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

/**
 * The people the radar sees, or null when its readings cannot be used now.
 * `pose` is the robot's latest pose and `now` the screen's clock, which keeps
 * this re-checking while the robot sits still and nothing else changes.
 */
export function useRadarPeople(pose: Pose | null, now: number): RadarPerson[] | null {
  const radar = useRadar()
  const stillness = useRef(new Stillness())
  return usableRadarPeople(radar, stillness.current.update(pose, now))
}
