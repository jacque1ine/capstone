import { afterEach, describe, expect, test, vi } from 'vitest'
import { PiThermalFeed } from '../robot/PiThermalFeed'

/**
 * The thermal feed's two promises: what the Pi sends is turned into the app's
 * own terms, and a feed that stops answering is called lost while its last
 * readings are kept, so the screen can grey them out and say how old they are.
 */

const cameras = [
  { serial: 'CAM1', min_c: 21.2, max_c: 36.4, center_c: 22, resolution: [160, 120], calibration: 'shutter' },
]
const analysis = [
  {
    serial: 'CAM1',
    ambient_c: 21.5,
    person_like: 1,
    people_source: 'model',
    people: [{ x: 40, y: 30, width: 80, height: 60, score: 0.82 }],
    hotspots: [
      { kind: 'person_like', new: true, center: [0.5, 0.5], area_fraction: 0.2, mean_c: 31, max_c: 36.4 },
    ],
    zones_c: [[21, 22]],
  },
]

function answerWith(ok: boolean) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (!ok) throw new Error('unreachable')
      return { ok: true, json: async () => (url.endsWith('/api/cameras') ? cameras : analysis) }
    }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the thermal feed', () => {
  test('readings from the Pi arrive in the app\'s own terms', async () => {
    answerWith(true)
    const feed = new PiThermalFeed('http://pi.test:8000/')
    feed.connect()
    await vi.waitFor(() => expect(feed.getState().status).toBe('live'))
    feed.disconnect()

    const [camera] = feed.getState().cameras
    expect(camera.serial).toBe('CAM1')
    expect(camera.calibrated).toBe(true)
    expect(camera.peopleFromModel).toBe(true)
    // A box in sensor pixels becomes a position as a fraction of the picture.
    expect(camera.people[0].centre).toEqual({ x: 0.5, y: 0.5 })
    expect(camera.hotspots[0]).toMatchObject({ kind: 'person_like', isNew: true, maxTemp: 36.4 })
    expect(feed.pictureUrl('CAM1', 'thermal')).toBe('http://pi.test:8000/cam/CAM1/thermal.jpg')
  })

  test('a feed that stops answering is lost, and keeps its last readings', async () => {
    answerWith(true)
    const feed = new PiThermalFeed('http://pi.test:8000')
    feed.connect()
    await vi.waitFor(() => expect(feed.getState().status).toBe('live'))
    const lastHeard = feed.getState().receivedAt

    answerWith(false)
    await vi.waitFor(() => expect(feed.getState().status).toBe('lost'))
    feed.disconnect()

    expect(feed.getState().cameras).toHaveLength(1)
    expect(feed.getState().receivedAt).toBe(lastHeard)
  })
})
