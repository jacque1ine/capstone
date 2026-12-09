import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PresenceLine } from '../components/ThermalCameraView'
import { RADAR_HOLD_S, RADAR_STILL } from '../config'
import { RadarHold, Stillness, presence, usableRadarPeople } from '../robot/presence'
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
    expect(presence(oneSeen, null)).toEqual({ someone: true, title: 'Person detected', detail: 'In camera view' })
    expect(presence(nobody, null)).toMatchObject({ someone: false, title: 'Nobody seen' })
    expect(presence({ ...nobody, warmBodies: 1 }, null)).toMatchObject({ someone: true, title: 'Person detected' })
    expect(presence({ ...oneSeen, people: [...oneSeen.people, ...oneSeen.people] }, null).title).toBe(
      '2 people detected',
    )
  })

  test('the radar adds how far away they are', () => {
    expect(presence(oneSeen, [person(2.34)])).toEqual({ someone: true, title: 'Person detected', detail: '2.3 m away' })
    expect(presence({ ...nobody, warmBodies: 2 }, [person(0.56)]).detail).toBe('0.6 m away')
  })

  test('the radar finds someone the camera cannot see, without saying which sensor', () => {
    expect(presence(nobody, [person(4)])).toEqual({ someone: true, title: 'Person detected', detail: '4.0 m away' })
  })

  test('"nobody" says which sensors looked', () => {
    expect(presence(nobody, []).detail).toBe('Camera and radar')
    expect(presence(null, []).detail).toBe('No thermal camera')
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

describe('radar people do not flicker', () => {
  test('a person stays for RADAR_HOLD_S after the radar drops them', () => {
    const hold = new RadarHold()
    const someone = [person(1.4)]
    expect(hold.update(someone, 0)).toBe(someone)
    expect(hold.update([], RADAR_HOLD_S * 1000 - 1)).toBe(someone)
    expect(hold.update([], RADAR_HOLD_S * 1000)).toEqual([])
  })

  test('nothing is held once the radar stops counting, e.g. the robot drives off', () => {
    const hold = new RadarHold()
    hold.update([person(1.4)], 0)
    expect(hold.update(null, 100)).toBeNull()
    expect(hold.update([], 200)).toEqual([])
  })
})

describe('the radar has no UI of its own', () => {
  afterEach(cleanup)

  test('there is no radar page', () => {
    expect(Object.keys(ROUTES)).not.toContain('radar')
  })

  test('who is in view is a reading, not a button', () => {
    render(<PresenceLine presence={presence(oneSeen, [person(2)])} />)
    expect(screen.getByRole('status').textContent).toContain('Person detected')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
