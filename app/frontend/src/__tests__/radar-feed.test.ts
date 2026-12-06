import { afterEach, describe, expect, test, vi } from 'vitest'
import { vitalWords } from '../components/RadarView'
import { PiRadarFeed } from '../robot/PiRadarFeed'

/**
 * The radar feed's promises: what the Pi sends is turned into the app's own
 * terms, a feed that stops answering is called lost while its last readings
 * are kept, and a breathing or pulse figure that cannot be trusted is never
 * shown as a number.
 */

const reading = {
  sensor: 'xm125',
  simulated: false,
  age_s: 0.3,
  range_m: { near: 0.3, far: 6.06 },
  beam_deg: 60,
  settle_s: { breathing: 10, pulse: 15 },
  status: 'live',
  people: [
    { id: 7, distance_m: 1.9, moving: true, still_s: 1, breathing: null, pulse: null },
    {
      id: 3,
      distance_m: 0.9,
      moving: false,
      still_s: 27,
      breathing: { per_min: 15.2, reliable: true },
      pulse: { per_min: 72.4, reliable: false },
    },
  ],
  structures: [{ distance_m: 4.6, strength: 0.55 }],
}

function answerWith(body: object | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      if (body === null) throw new Error('unreachable')
      return { ok: true, json: async () => body }
    }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the radar feed', () => {
  test("readings from the Pi arrive in the app's own terms", async () => {
    answerWith(reading)
    const feed = new PiRadarFeed('http://pi.test:8001/')
    feed.connect()
    await vi.waitFor(() => expect(feed.getState().status).toBe('live'))
    feed.disconnect()

    const state = feed.getState()
    expect(state.sensor).toBe('ready')
    // Nearest first, whatever order the Pi sent them in.
    expect(state.people.map((p) => p.id)).toEqual([3, 7])
    expect(state.people[0]).toMatchObject({
      distance: 0.9,
      breathing: { perMinute: 15.2, reliable: true },
      pulse: { perMinute: 72.4, reliable: false },
    })
    // Degrees from the Pi become radians, like every other angle in the app.
    expect(state.beamWidth).toBeCloseTo(Math.PI / 3)
    expect(state.structures).toEqual([{ distance: 4.6, strength: 0.55 }])
  })

  test('a feed that stops answering is lost, and keeps its last readings', async () => {
    answerWith(reading)
    const feed = new PiRadarFeed('http://pi.test:8001')
    feed.connect()
    await vi.waitFor(() => expect(feed.getState().status).toBe('live'))
    const lastHeard = feed.getState().receivedAt

    answerWith(null)
    await vi.waitFor(() => expect(feed.getState().status).toBe('lost'))
    feed.disconnect()

    expect(feed.getState().people).toHaveLength(2)
    expect(feed.getState().receivedAt).toBe(lastHeard)
  })

  test('a Pi whose sensor has stalled is not treated as a working radar', async () => {
    answerWith({ ...reading, age_s: 30 })
    const feed = new PiRadarFeed('http://pi.test:8001')
    feed.connect()
    await vi.waitFor(() => expect(feed.getState().status).toBe('live'))
    feed.disconnect()

    expect(feed.getState().sensor).toBe('not-answering')
  })
})

describe('breathing and pulse', () => {
  const still = { moving: false, stillFor: 27 }

  test('a trusted reading is a number', () => {
    expect(vitalWords({ perMinute: 15.2, reliable: true }, still, 10, 'breaths/min')).toEqual({
      words: '15 breaths/min',
      isReading: true,
    })
  })

  test('an untrusted reading is never shown as a number', () => {
    const shown = vitalWords({ perMinute: 72.4, reliable: false }, still, 15, 'beats/min')
    expect(shown.isReading).toBe(false)
    expect(shown.words).not.toMatch(/\d/)
  })

  test('someone who has not held still long enough is told how long is left', () => {
    expect(vitalWords(null, { moving: false, stillFor: 4 }, 10, 'breaths/min').words).toBe('Hold still 6 s')
    expect(vitalWords(null, { moving: true, stillFor: 0 }, 10, 'breaths/min').words).toBe('Moving')
  })
})
