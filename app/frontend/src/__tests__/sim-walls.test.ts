import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { fakeFloors, fakeMapFor, fakeWallsFor } from '../robot/fakeMap'
import { circleHitsWall } from '../robot/occupancy'
import type { FloorId, Pose } from '../robot/types'
import { FAKE_ROBOT_START, ROBOT_RADIUS_M, SPEED_LIMITS } from '../config'

function driveStraight(floor: FloorId, pose: Pose, ms: number): Pose {
  const link = new FakeRobotLink({ ...FAKE_ROBOT_START, floor, pose })
  link.connect()
  link.drive({ forward: 1, turn: 0, speedLimit: SPEED_LIMITS.fast })
  vi.advanceTimersByTime(ms)
  link.disconnect()
  return link.getState()!.pose
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the simulated robot and the walls of the fake house', () => {
  test('stops at the wall between the upstairs rooms on floor 1', () => {
    const wallX = 4.2
    const start = { x: 5.0, y: 6.0, theta: Math.PI }

    const end = driveStraight('1', start, 5000)

    expect(end.x).toBeLessThan(start.x)
    expect(end.x - ROBOT_RADIUS_M).toBeGreaterThan(wallX)
  })

  test('stops at the wall of the mapped room on floor 2', () => {
    const wallX = 7.4
    const start = { x: 6.0, y: 6.5, theta: 0 }

    const end = driveStraight('2', start, 5000)

    expect(end.x).toBeGreaterThan(start.x)
    expect(end.x + ROBOT_RADIUS_M).toBeLessThan(wallX)
  })

  test('slides along a wall it meets at an angle', () => {
    const wallX = 4.2
    const start = { x: 5.0, y: 5.0, theta: Math.PI - 0.4 }

    const end = driveStraight('1', start, 3000)

    expect(end.x - ROBOT_RADIUS_M).toBeGreaterThan(wallX)
    expect(end.y).toBeGreaterThan(start.y + 0.5)
  })

  test('drives through the doorway into the hall on floor 1', () => {
    const doorwayY = 4.1
    const start = { x: 2.55, y: 5.5, theta: -Math.PI / 2 }

    const end = driveStraight('1', start, 3000)

    expect(end.y + ROBOT_RADIUS_M).toBeLessThan(doorwayY)
  })

  test('drives through the doorway out of the mapped room on floor 2', () => {
    const doorwayX = 7.4
    const start = { x: 6.5, y: 4.9, theta: 0 }

    const end = driveStraight('2', start, 1500)

    expect(end.x - ROBOT_RADIUS_M).toBeGreaterThan(doorwayX)
  })

  test('the drawn breadcrumb path and the starting pose are clear of every wall', () => {
    for (const floor of fakeFloors) {
      const map = fakeMapFor(floor)
      const walls = fakeWallsFor(floor)
      if (!map || !walls) continue
      const crumbs = map.breadcrumbs
      for (let i = 1; i < crumbs.length; i++) {
        const a = crumbs[i - 1]
        const b = crumbs[i]
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / walls.resolution)
        for (let s = 0; s <= steps; s++) {
          const x = a.x + ((b.x - a.x) * s) / steps
          const y = a.y + ((b.y - a.y) * s) / steps
          expect(circleHitsWall(walls, x, y, ROBOT_RADIUS_M), `floor ${floor} at ${x}, ${y}`).toBe(false)
        }
      }
    }
    const { pose, floor } = FAKE_ROBOT_START
    expect(circleHitsWall(fakeWallsFor(floor)!, pose.x, pose.y, ROBOT_RADIUS_M)).toBe(false)
  })
})
