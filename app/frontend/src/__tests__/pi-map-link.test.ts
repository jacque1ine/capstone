import { afterEach, describe, expect, test, vi } from 'vitest'
import { PiMapRobotLink, decodeCells, type PiMapReading } from '../robot/PiMapRobotLink'
import { personLabel } from '../components/FloorMap'
import { createLink } from '../robot/sources'

/**
 * The Pi map link's promises: the Pi's grid arrives as the app's occupancy
 * grid, people land where the Pi placed them, a feed that stops is called
 * lost while its last map is kept, and ending a scan clears the map on the Pi.
 */

// 3 x 2 cells, bottom row first: unknown, free, wall / free, free, unknown.
const cells = btoa(String.fromCharCode(255, 0, 100, 0, 0, 255))

const reading: PiMapReading = {
  status: 'ok',
  resolution_m: 0.05,
  width: 3,
  height: 2,
  origin_m: { x: -1, y: -2 },
  cells_base64: cells,
  pose: { x_m: 0.4, y_m: -0.2, heading_rad: 1.5 },
  trail_m: [
    [0, 0],
    [0.4, -0.2],
  ],
  people: [
    { id: 2, x_m: 1.9, y_m: 0.7, sources: ['camera', 'radar'], located: true, in_view: true, seen_s_ago: 0.4, breathing_per_min: 15.2 },
    { id: 1, x_m: -0.5, y_m: 2, sources: ['radar'], located: false, in_view: false, seen_s_ago: 42 },
  ],
  age_s: 0.3,
}

function answerWith(body: object | null) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (body === null) throw new Error('unreachable')
    return { ok: true, json: async () => body }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the Pi map link', () => {
  test('signed cell bytes survive the trip', () => {
    expect(Array.from(decodeCells(cells))).toEqual([-1, 0, 100, 0, 0, -1])
  })

  test("the Pi's grid, pose and people arrive in the app's own terms", async () => {
    answerWith(reading)
    const link = new PiMapRobotLink('http://pi.test:8000/')
    link.connect()
    await settle()
    link.disconnect()

    const map = link.getMap('1')
    expect(map?.occupancy).toMatchObject({ width: 3, height: 2, resolution: 0.05, origin: { x: -1, y: -2 } })
    expect(Array.from(map?.occupancy?.data ?? [])).toEqual([-1, 0, 100, 0, 0, -1])
    expect(map?.breadcrumbs).toEqual([{ x: 0, y: 0 }, { x: 0.4, y: -0.2 }])
    expect(map?.people?.[0]).toMatchObject({ id: 2, x: 1.9, y: 0.7, seenBy: ['camera', 'radar'], inView: true, breathing: 15.2 })
    expect(link.getState()).toMatchObject({ pose: { x: 0.4, y: -0.2, theta: 1.5 }, signal: 'strong', robotBattery: null })
    expect(link.getMap('2')).toBeNull()
  })

  test('it is read-only and is offered as a source', () => {
    const link = createLink('pi')
    expect(link).toBeInstanceOf(PiMapRobotLink)
    expect(link.capabilities?.canDrive).toBe(false)
  })

  test('a feed that stops answering is lost, and the last map stays', async () => {
    answerWith(reading)
    const link = new PiMapRobotLink('http://pi.test:8000')
    link.connect()
    await settle()
    link.disconnect()
    answerWith(null)
    link.connect()
    await settle()
    link.disconnect()

    expect(link.getState()?.signal).toBe('lost')
    expect(link.getMap('1')?.occupancy?.width).toBe(3)
  })

  test('ending a scan clears the map here and on the Pi', async () => {
    const fetchMock = answerWith(reading)
    const link = new PiMapRobotLink('http://pi.test:8000')
    link.connect()
    await settle()
    link.disconnect()
    link.endScan()

    expect(link.getMap('1')).toBeNull()
    const reset = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/api/map/reset'))
    expect(reset?.[1]).toMatchObject({ method: 'POST' })
  })

  test('a mark says who saw the person, and its age once they are out of view', () => {
    const base = { id: 1, x: 0, y: 0, located: true, breathing: null }
    expect(personLabel({ ...base, seenBy: ['camera', 'radar'], inView: true, seenAgo: 0, breathing: 15.2 })).toBe(
      'Person · camera and radar · breathing 15/min',
    )
    expect(personLabel({ ...base, seenBy: ['radar'], located: false, inView: true, seenAgo: 1 })).toBe(
      'Person · radar · direction not known',
    )
    expect(personLabel({ ...base, seenBy: ['camera'], inView: false, seenAgo: 42 })).toBe('Person · seen 42 s ago')
  })
})
