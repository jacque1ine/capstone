import { STALE_AFTER_MS } from '../config'
import { PollingFeed } from './PollingFeed'
import type { RadarFeed, RadarSensor, RadarState, RadarVital } from './RadarFeed'

type PiVital = { per_min: number; reliable: boolean } | null

type PiReading = {
  status: 'starting' | 'warming_up' | 'live' | 'reconnecting'
  simulated: boolean
  /** Seconds since the sensor last produced a reading. */
  age_s: number
  range_m: { near: number; far: number }
  beam_deg: number
  settle_s: { breathing: number; pulse: number }
  people: {
    id: number
    distance_m: number
    moving: boolean
    still_s: number
    breathing: PiVital
    pulse: PiVital
  }[]
  structures: { distance_m: number; strength: number }[]
}

const EMPTY: RadarState = {
  status: 'connecting',
  sensor: 'not-answering',
  simulated: false,
  range: { near: 0, far: 0 },
  beamWidth: 0,
  settle: { breathing: 0, pulse: 0 },
  people: [],
  structures: [],
  receivedAt: null,
}

export class PiRadarFeed extends PollingFeed<RadarState> implements RadarFeed {
  constructor(baseUrl: string) {
    super(baseUrl, EMPTY)
  }

  protected async read(signal: AbortSignal): Promise<RadarState> {
    return toState(await this.getJson<PiReading>('/api/radar', signal))
  }
}

function toState(reading: PiReading): RadarState {
  return {
    status: 'live',
    sensor: sensorState(reading),
    simulated: reading.simulated,
    range: reading.range_m,
    beamWidth: (reading.beam_deg * Math.PI) / 180,
    settle: reading.settle_s,
    people: reading.people
      .map((p) => ({
        id: p.id,
        distance: p.distance_m,
        moving: p.moving,
        stillFor: p.still_s,
        breathing: toVital(p.breathing),
        pulse: toVital(p.pulse),
      }))
      .sort((a, b) => a.distance - b.distance),
    structures: reading.structures.map((s) => ({ distance: s.distance_m, strength: s.strength })),
    receivedAt: Date.now(),
  }
}

// The Pi can answer HTTP while its sensor is stalled or warming up.
function sensorState(reading: PiReading): RadarSensor {
  if (reading.status === 'live' && reading.age_s * 1000 <= STALE_AFTER_MS) return 'ready'
  if (reading.status === 'warming_up' || reading.status === 'starting') return 'warming-up'
  return 'not-answering'
}

function toVital(vital: PiVital): RadarVital | null {
  return vital ? { perMinute: vital.per_min, reliable: vital.reliable } : null
}
