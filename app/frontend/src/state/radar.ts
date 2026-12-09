import { useEffect, useRef, useSyncExternalStore } from 'react'
import { RADAR_FEED_URL } from '../config'
import { PiRadarFeed } from '../robot/PiRadarFeed'
import type { RadarFeed, RadarPerson, RadarState } from '../robot/RadarFeed'
import { RadarHold, Stillness, usableRadarPeople } from '../robot/presence'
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

/** The radar's people, or null when they cannot be used now. `now` keeps it re-checking. */
export function useRadarPeople(pose: Pose | null, now: number): RadarPerson[] | null {
  const radar = useRadar()
  const stillness = useRef(new Stillness())
  const hold = useRef(new RadarHold())
  return hold.current.update(usableRadarPeople(radar, stillness.current.update(pose, now)), now)
}
