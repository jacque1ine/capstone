import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PresenceLine } from '../components/ThermalCameraView'
import { RADAR_STILL } from '../config'
import { Stillness, presence, usableRadarPeople } from '../robot/presence'
import type { RadarPerson, RadarState } from '../robot/RadarFeed'
import { ROUTES } from '../state/navigation'

/**
 * Who is in view: one answer from the thermal camera, with the radar adding
 * to it. The radar has no screen of its own, and its people only count while
 * the robot holds still, because driving makes walls look like people.
 */

const nobody = { people: [], warmBodies: 0, peopleFromModel: true }
const oneSeen = { ...nobody, people: [{ centre: { x: 0.5, y: 0.5 }, confidence: 0.9 }] }

function person(distance: number): RadarPerson {
  return { id: 1, distance, moving: false, stillFor: 10, breathing: null, pulse: null }
}

function radar(patch: Partial<RadarState> = {}): RadarState {
  return {
    status: 'live',
    sensor: 'ready',
    simulated: false,
    range: { near: 0.3, far: 6 },
    beamWidth: Math.PI / 3,
    settle: { breathing: 10, pulse: 15 },
    people: [person(2.34)],
    structures: [],
    receivedAt: 1,
    ...patch,
  }
}

describe('who is in view', () => {
  test('the camera alone', () => {
    expect(presence(oneSeen, null)).toMatchObject({ someone: true, title: '1 person seen' })
    expect(presence(nobody, null)).toMatchObject({ someone: false, title: 'Nobody seen' })
    expect(presence({ ...nobody, warmBodies: 1 }, null)).toMatchObject({ someone: true, title: 'Warm body in view' })
  })

  test('the radar adds a distance to a person the camera sees', () => {
    expect(presence(oneSeen, [person(2.34)])).toEqual({
      someone: true,
      title: '1 person seen',
      detail: 'Radar: 2.3 m away',
    })
  })

  test('the radar finds someone the camera cannot see', () => {
    expect(presence(nobody, [person(4)])).toEqual({
      someone: true,
      title: 'Someone in range',
      detail: 'Radar only · 4.0 m',
    })
  })

  test('"nobody" says which sensors looked', () => {
    expect(presence(nobody, []).detail).toBe('Camera and radar')
    expect(presence(null, []).detail).toBe('Radar only')
    expect(presence({ ...nobody, peopleFromModel: false }, null).detail).toBe('No person detector')
  })

  test('with neither sensor, it never claims nobody is there', () => {
    expect(presence(null, null)).toMatchObject({ someone: false, title: 'No person check' })
  })
})

describe('when the radar counts', () => {
  test('only while the robot is still, and only from a real, working sensor', () => {
    expect(usableRadarPeople(radar(), true)).toHaveLength(1)
    expect(usableRadarPeople(radar(), false)).toBeNull()
    expect(usableRadarPeople(radar({ status: 'lost' }), true)).toBeNull()
    expect(usableRadarPeople(radar({ sensor: 'warming-up' }), true)).toBeNull()
    expect(usableRadarPeople(radar({ simulated: true }), true)).toBeNull()
  })

  test('the robot is still once it has stayed put long enough', () => {
    const wait = RADAR_STILL.forS * 1000
    const still = new Stillness()
    const at = { x: 1, y: 1, theta: 0 }
    expect(still.update(at, 0)).toBe(false)
    expect(still.update({ ...at, x: 1 + RADAR_STILL.driftM / 2 }, wait - 1)).toBe(false)
    expect(still.update(at, wait)).toBe(true)

    // Driving off starts the wait again.
    expect(still.update({ ...at, x: 1.5 }, wait + 100)).toBe(false)
    expect(still.update({ ...at, x: 1.5 }, 2 * wait + 100)).toBe(true)
    // So does turning on the spot.
    expect(still.update({ x: 1.5, y: 1, theta: 0.5 }, 2 * wait + 200)).toBe(false)
    // And losing the pose.
    expect(still.update(null, 3 * wait)).toBe(false)
  })
})

describe('the radar has no UI of its own', () => {
  afterEach(cleanup)

  test('there is no radar page', () => {
    expect(Object.keys(ROUTES)).not.toContain('radar')
  })

  test('who is in view is a reading, not a button', () => {
    render(<PresenceLine presence={presence(oneSeen, [person(2)])} />)
    expect(screen.getByRole('status').textContent).toContain('1 person seen')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
