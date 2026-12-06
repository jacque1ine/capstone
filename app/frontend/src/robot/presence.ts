import { RADAR_STILL } from '../config'
import type { RadarPerson, RadarState } from './RadarFeed'
import type { ThermalCamera } from './ThermalFeed'
import type { Pose } from './types'

/**
 * Is somebody there? One answer from two sensors.
 *
 * The thermal camera is the main one: it sees people and warm bodies, but only
 * in its picture, and smoke or a sofa can hide someone. The radar supplements
 * it: it sees through both and gives a distance, but not a direction, and it
 * finds people by what moves, so it is only trusted while the robot holds
 * still (see Stillness). The radar has no screen of its own; this is the only
 * place its readings reach the crew.
 *
 * Breathing and pulse from the radar are deliberately not used: they are not
 * validated, and they are personal information (docs/open-questions.md).
 */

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
  // Kept short: this shares the top bar with the temperature readout.
  const away = radar && radar.length > 0 ? `${radar[0].distance.toFixed(1)} m` : null
  const nearest = away && `${away} away`
  const seen = camera?.people.length ?? 0

  if (seen > 0) {
    return {
      someone: true,
      title: `${seen} ${seen === 1 ? 'person' : 'people'} seen`,
      detail: nearest ? `Radar: ${nearest}` : 'Person detector',
    }
  }
  // The camera sees nobody, but the radar does: behind smoke, a wall or
  // furniture, or outside the picture.
  if (nearest) {
    return { someone: true, title: 'Someone in range', detail: `Radar only · ${away}` }
  }
  if (camera && camera.warmBodies > 0) {
    return { someone: true, title: 'Warm body in view', detail: 'Thermal camera' }
  }
  if (!camera && !radar) {
    return { someone: false, title: 'No person check', detail: 'No thermal camera' }
  }
  return {
    someone: false,
    title: 'Nobody seen',
    detail: !camera
      ? 'Radar only'
      : radar
        ? 'Camera and radar'
        : camera.peopleFromModel
          ? 'Thermal camera'
          : 'No person detector',
  }
}

/**
 * The radar's people, or null when they cannot be trusted: the feed is down,
 * the sensor is not answering, the readings are made up, or the robot has not
 * held still long enough for walls to stop looking like people.
 */
export function usableRadarPeople(radar: RadarState, robotStill: boolean): RadarPerson[] | null {
  if (!robotStill) return null
  if (radar.status !== 'live' || radar.sensor !== 'ready' || radar.simulated) return null
  return radar.people
}

/**
 * Whether the robot has held still for RADAR_STILL.forS. Fed the latest pose
 * on every update; a pose that drifts further than odometry noise from where
 * it settled starts the wait again.
 */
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
