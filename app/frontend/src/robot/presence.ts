import { RADAR_HOLD_S, RADAR_STILL } from '../config'
import type { RadarPerson, RadarState } from './RadarFeed'
import type { ThermalCamera } from './ThermalFeed'
import type { Pose } from './types'

export type Presence = {
  /** Somebody, or something that could be somebody, is there. */
  someone: boolean
  title: string
  detail: string
}

type CameraView = Pick<ThermalCamera, 'people' | 'warmBodies' | 'peopleFromModel'>

/**
 * @param camera the robot's thermal camera, or null when it is not connected.
 * @param radar the people the radar sees, nearest first, or null when its
 *   readings cannot be used right now (see usableRadarPeople).
 */
export function presence(camera: CameraView | null, radar: readonly RadarPerson[] | null): Presence {
  // Which sensor found them does not matter to the crew: only that someone is
  // there, how many where the camera can count them, and how far where the radar can tell.
  const seen = camera?.people.length ?? 0
  const nearest = radar && radar.length > 0 ? radar[0].distance : null
  if (seen > 0 || (camera?.warmBodies ?? 0) > 0 || nearest !== null) {
    return {
      someone: true,
      title: seen > 1 ? `${seen} people detected` : 'Person detected',
      detail: nearest !== null ? `${nearest.toFixed(1)} m away` : 'In camera view',
    }
  }
  if (!camera && !radar) {
    return { someone: false, title: 'No person check', detail: 'No thermal camera' }
  }
  return {
    someone: false,
    title: 'Nobody seen',
    detail: !camera
      ? 'No thermal camera'
      : radar
        ? 'Camera and radar'
        : camera.peopleFromModel
          ? 'Thermal camera'
          : 'No person detector',
  }
}

/** The radar's people, or null if the feed is down, simulated, or the robot is moving. */
export function usableRadarPeople(radar: RadarState, robotStill: boolean): RadarPerson[] | null {
  if (!robotStill) return null
  if (radar.status !== 'live' || radar.sensor !== 'ready' || radar.simulated) return null
  return radar.people
}

/** True once the pose has stayed within RADAR_STILL's drift for RADAR_STILL.forS. */
export class Stillness {
  private anchor: Pose | null = null
  private since = 0

  update(pose: Pose | null, now: number): boolean {
    if (!pose) {
      this.anchor = null
      return false
    }
    if (!this.anchor || moved(this.anchor, pose)) {
      this.anchor = pose
      this.since = now
    }
    return now - this.since >= RADAR_STILL.forS * 1000
  }
}

function moved(a: Pose, b: Pose): boolean {
  const turn = Math.abs(Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta)))
  return Math.hypot(b.x - a.x, b.y - a.y) > RADAR_STILL.driftM || turn > RADAR_STILL.driftRad
}

/** Keeps the radar's last people for RADAR_HOLD_S after they drop out, so the line does not flicker. */
export class RadarHold {
  private last: RadarPerson[] = []
  private at = 0

  update(people: RadarPerson[] | null, now: number): RadarPerson[] | null {
    if (people === null) {
      this.last = []
      return null
    }
    if (people.length > 0) {
      this.last = people
      this.at = now
      return people
    }
    return now - this.at < RADAR_HOLD_S * 1000 ? this.last : people
  }
}
