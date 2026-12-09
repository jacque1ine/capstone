import { describe, expect, test } from 'vitest'
import { HeatTrail, heatSample, hottestHeat, markThreshold } from '../robot/heatTrail'
import type { ThermalCamera, ThermalHotspot, ThermalState } from '../robot/ThermalFeed'
import type { RobotState } from '../robot/types'
import { CAMERA_ROTATION_DEG, HEAT_TRAIL } from '../config'
import { upright, uprightHfovDeg } from '../robot/cameraRotation'

const NOW = 1_000_000

/** A hotspot at `x` across the upright picture, placed where the turned camera reports it. */
function hotspot(maxTemp: number, x = 0.5, kind: ThermalHotspot['kind'] = 'hot_object'): ThermalHotspot {
  const centre = upright({ x, y: 0.5 }, ((360 - CAMERA_ROTATION_DEG) % 360) as typeof CAMERA_ROTATION_DEG)
  return { kind, isNew: true, centre, areaFraction: 0.05, meanTemp: maxTemp - 5, maxTemp }
}

function camera(patch: Partial<ThermalCamera> = {}): ThermalCamera {
  return {
    serial: 'cam',
    roomTemp: 21,
    minTemp: 18,
    maxTemp: 30,
    centreTemp: 22,
    calibrated: true,
    people: [],
    peopleFromModel: true,
    warmBodies: 0,
    hotspots: [],
    zones: [],
    ...patch,
  }
}

function thermal(cam: ThermalCamera, receivedAt = NOW): ThermalState {
  return { status: 'live', cameras: [cam], receivedAt }
}

function robot(patch: Partial<RobotState> = {}): RobotState {
  return {
    pose: { x: 1, y: 2, theta: 0 },
    floor: '1',
    robotBattery: 80,
    thermalBattery: 100,
    signal: 'strong',
    mapping: true,
    hottestTemp: null,
    lastUpdate: NOW,
    lifted: false,
    ...patch,
  }
}

describe('what counts as heat', () => {
  test('the bar is room + 10 °C, and never below 35 °C', () => {
    expect(markThreshold(21)).toBe(35)
    expect(markThreshold(5)).toBe(HEAT_TRAIL.minC)
    expect(markThreshold(30)).toBe(40)
  })

  test('a warm laptop is not marked; a hot radiator is', () => {
    expect(hottestHeat(camera({ hotspots: [hotspot(28)] }))).toBeNull()
    expect(hottestHeat(camera({ hotspots: [hotspot(45)] }))?.temp).toBe(45)
  })

  test('a 37 °C person is not heat, whether the hotspot or the detector says so', () => {
    expect(hottestHeat(camera({ hotspots: [hotspot(37, 0.5, 'person_like')] }))).toBeNull()
    const inBox = camera({
      hotspots: [hotspot(37, 0.5)],
      people: [{ centre: { x: 0.5, y: 0.5 }, box: { x: 0.4, y: 0.2, w: 0.2, h: 0.6 }, confidence: 0.9 }],
    })
    expect(hottestHeat(inBox)).toBeNull()
  })

  test('something hotter than any person still counts, even if called a person', () => {
    const hot = camera({ hotspots: [hotspot(60, 0.5, 'person_like')] })
    expect(hottestHeat(hot)?.temp).toBe(60)
  })

  test('the hottest non-person wins over a person', () => {
    const cam = camera({ hotspots: [hotspot(37, 0.2, 'person_like'), hotspot(40, 0.8)] })
    expect(hottestHeat(cam)).toEqual({ temp: 40, pictureX: 0.8 })
  })

  test('very hot with no outlined hotspot is still marked, straight ahead', () => {
    expect(hottestHeat(camera({ maxTemp: 120 }))).toEqual({ temp: 120, pictureX: 0.5 })
    // ...but not when it could be a person.
    expect(hottestHeat(camera({ maxTemp: 37 }))).toBeNull()
  })
})

describe('pairing a reading with the robot', () => {
  const hot = camera({ hotspots: [hotspot(80, 0.5)] })

  test('marks where the robot is, facing where the heat was', () => {
    const sample = heatSample(thermal(hot), robot({ pose: { x: 3, y: 4, theta: 1 } }))
    expect(sample).toMatchObject({ floor: '1', x: 3, y: 4, temp: 80 })
    expect(sample?.bearing).toBeCloseTo(1)
  })

  test('heat on the left of the picture is to the robot\'s left', () => {
    const left = camera({ hotspots: [hotspot(80, 0)] })
    const sample = heatSample(thermal(left), robot())
    expect(sample?.bearing).toBeCloseTo(((uprightHfovDeg() / 2) * Math.PI) / 180)
  })

  test('skips readings it cannot trust', () => {
    expect(heatSample(thermal(hot), robot({ signal: 'lost' }))).toBeNull()
    expect(heatSample({ ...thermal(hot), status: 'lost' }, robot())).toBeNull()
    expect(heatSample(thermal(camera({ ...hot, calibrated: false })), robot())).toBeNull()
    expect(heatSample(thermal(hot, NOW + HEAT_TRAIL.pairWindowMs + 1), robot())).toBeNull()
    expect(heatSample(thermal(hot), null)).toBeNull()
  })
})

describe('the trail', () => {
  const at = (x: number, temp: number, floor: '1' | '2' = '1') => ({ floor, x, y: 0, temp, bearing: 0 })

  test('one mark per spacing; the hotter one stays', () => {
    const trail = new HeatTrail()
    expect(trail.add(at(0, 40))).toBe(true)
    expect(trail.add(at(0.1, 38))).toBe(false)
    expect(trail.add(at(0.1, 50))).toBe(true)
    expect(trail.forFloor('1')).toHaveLength(1)
    expect(trail.forFloor('1')[0]).toMatchObject({ temp: 50, kind: 'seen' })

    trail.add(at(1, 40))
    expect(trail.forFloor('1')).toHaveLength(2)
  })

  test('floors are kept apart, and clear() empties it', () => {
    const trail = new HeatTrail()
    trail.add(at(0, 40, '1'))
    trail.add(at(0, 40, '2'))
    expect(trail.forFloor('1')).toHaveLength(1)
    expect(trail.forFloor('2')).toHaveLength(1)
    trail.clear()
    expect(trail.isEmpty()).toBe(true)
  })
})
