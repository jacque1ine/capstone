import { HEAT_TRAIL, THERMAL_HFOV_DEG } from '../config'
import type { ThermalCamera, ThermalHotspot, ThermalState } from './ThermalFeed'
import type { FloorId, HeatPoint, RobotState } from './types'

/**
 * Heat trail: where the robot was when its camera saw heat, and which way.
 * The camera has no range, so each mark is a wedge, not a position. Patches
 * that look like a person are skipped unless hotter than a person can be.
 */

export type HeatSample = {
  floor: FloorId
  x: number
  y: number
  temp: number
  /** Which way the heat was, radians in the map frame. */
  bearing: number
}

/**
 * Pair the latest thermal reading with the robot's position, or null when the
 * pair cannot be trusted or there is nothing hot enough to mark.
 */
export function heatSample(thermal: ThermalState, robot: RobotState | null): HeatSample | null {
  if (!robot || robot.signal === 'lost') return null
  if (thermal.status !== 'live' || thermal.receivedAt === null) return null
  // Reading and position must be from about the same moment.
  if (Math.abs(thermal.receivedAt - robot.lastUpdate) > HEAT_TRAIL.pairWindowMs) return null

  // The first camera is the one on the robot, as on the Drive screen.
  const camera = thermal.cameras[0]
  if (!camera || !camera.calibrated) return null // readings run high until then

  const heat = hottestHeat(camera)
  if (!heat) return null

  const offAxis = (0.5 - heat.pictureX) * ((THERMAL_HFOV_DEG * Math.PI) / 180)
  return {
    floor: robot.floor,
    x: robot.pose.x,
    y: robot.pose.y,
    temp: heat.temp,
    // Left of the picture is the robot's left, which is anticlockwise.
    bearing: wrapAngle(robot.pose.theta + offAxis),
  }
}

/** The lowest temperature worth a mark in this room. */
export function markThreshold(roomTemp: number): number {
  return Math.max(roomTemp + HEAT_TRAIL.aboveRoomC, HEAT_TRAIL.minC)
}

/**
 * The hottest thing in view that is not a person, and where it sits across
 * the picture (0 left, 1 right), or null when nothing passes the threshold.
 */
export function hottestHeat(camera: ThermalCamera): { temp: number; pictureX: number } | null {
  const threshold = markThreshold(camera.roomTemp)
  const candidates = camera.hotspots.filter(
    (h) => h.maxTemp >= threshold && (!looksLikePerson(h, camera) || h.maxTemp > HEAT_TRAIL.personMaxC),
  )
  if (candidates.length > 0) {
    const hottest = candidates.reduce((a, b) => (b.maxTemp > a.maxTemp ? b : a))
    return { temp: hottest.maxTemp, pictureX: hottest.centre.x }
  }
  // Very hot but not outlined as a hotspot (e.g. fills the picture): mark it straight ahead.
  if (camera.maxTemp >= threshold && camera.maxTemp > HEAT_TRAIL.personMaxC) {
    return { temp: camera.maxTemp, pictureX: 0.5 }
  }
  return null
}

function looksLikePerson(hotspot: ThermalHotspot, camera: ThermalCamera): boolean {
  if (hotspot.kind === 'person_like') return true
  const { x, y } = hotspot.centre
  return camera.people.some(
    (p) => p.box !== undefined && x >= p.box.x && x <= p.box.x + p.box.w && y >= p.box.y && y <= p.box.y + p.box.h,
  )
}

/** The marks for one scan, one per HEAT_TRAIL.spacingM of path, per floor. */
export class HeatTrail {
  private marks = new Map<FloorId, HeatSample[]>()

  /** Near an existing mark, the hotter one stays. Returns true if the trail changed. */
  add(sample: HeatSample): boolean {
    const list = this.marks.get(sample.floor) ?? []
    const near = list.findIndex((m) => Math.hypot(m.x - sample.x, m.y - sample.y) < HEAT_TRAIL.spacingM)
    if (near >= 0) {
      if (sample.temp <= list[near].temp) return false
      list[near] = sample
    } else {
      list.push(sample)
    }
    this.marks.set(sample.floor, list)
    return true
  }

  forFloor(floor: FloorId): HeatPoint[] {
    return (this.marks.get(floor) ?? []).map((m) => ({
      x: m.x,
      y: m.y,
      temp: m.temp,
      kind: 'seen',
      bearing: m.bearing,
    }))
  }

  isEmpty(): boolean {
    return this.marks.size === 0
  }

  clear(): void {
    this.marks.clear()
  }
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}
