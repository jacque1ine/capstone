import { MIN_UPDATE_HZ, STALE_AFTER_MS } from '../config'
import type { RadarFeed, RadarSensor, RadarState, RadarVital } from './RadarFeed'

/**
 * Radar data from the Raspberry Pi the XM125 radar is plugged into.
 *
 * The Pi runs experiments/xm125-radar/radard.py, which reads the sensor, finds
 * people and fixed structures, and serves one JSON reading over HTTP. This
 * polls it the same way PiThermalFeed polls the thermal server: at the rate
 * the specs ask of every other reading (specs.md 9), calling the feed lost
 * when a poll fails or takes longer than the stale limit (specs.md 5).
 *
 * Like the thermal feed, this is a stopgap beside the robot contract, not
 * inside it. See docs/open-questions.md.
 */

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

export class PiRadarFeed implements RadarFeed {
  readonly source: string
  private state: RadarState = EMPTY
  private listeners = new Set<() => void>()
  private timer: number | null = null
  private polling = false

  constructor(baseUrl: string) {
    this.source = baseUrl.replace(/\/+$/, '')
  }

  getState = (): RadarState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  connect(): void {
    if (this.timer !== null) return
    void this.poll()
    this.timer = window.setInterval(() => void this.poll(), 1000 / MIN_UPDATE_HZ)
  }

  disconnect(): void {
    if (this.timer === null) return
    window.clearInterval(this.timer)
    this.timer = null
  }

  private async poll(): Promise<void> {
    // One poll at a time: a slow network must not stack requests up.
    if (this.polling) return
    this.polling = true
    try {
      const response = await fetch(`${this.source}/api/radar`, {
        signal: AbortSignal.timeout(STALE_AFTER_MS),
      })
      if (!response.ok) throw new Error(`radar: ${response.status}`)
      this.set(toState((await response.json()) as PiReading))
    } catch {
      // Keep the last readings: the screen greys them out and shows their age.
      if (this.state.status !== 'lost') this.set({ ...this.state, status: 'lost' })
    } finally {
      this.polling = false
    }
  }

  private set(next: RadarState): void {
    this.state = next
    for (const listener of this.listeners) listener()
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

/**
 * The Pi can be answering while its sensor is not: unplugged, restarting, or
 * stalled. A reading older than the stale limit counts as not answering.
 */
function sensorState(reading: PiReading): RadarSensor {
  if (reading.status === 'live' && reading.age_s * 1000 <= STALE_AFTER_MS) return 'ready'
  if (reading.status === 'warming_up' || reading.status === 'starting') return 'warming-up'
  return 'not-answering'
}

function toVital(vital: PiVital): RadarVital | null {
  return vital ? { perMinute: vital.per_min, reliable: vital.reliable } : null
}
