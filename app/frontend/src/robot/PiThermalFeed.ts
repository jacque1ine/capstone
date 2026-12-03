import { MIN_UPDATE_HZ, STALE_AFTER_MS } from '../config'
import type {
  ThermalCamera,
  ThermalFeed,
  ThermalHotspotKind,
  ThermalPictureKind,
  ThermalState,
} from './ThermalFeed'

/**
 * Thermal data from the Raspberry Pi the FLIR ONE Pro is plugged into.
 *
 * The Pi runs github.com/tairamehta/flir-pi, which serves the pictures and the
 * analysis over plain HTTP on the local network. This polls it at the same
 * rate the specs ask of every other reading (specs.md 9), and calls the feed
 * lost when a poll fails or takes longer than the stale limit (specs.md 5).
 *
 * This is a stopgap that sits beside the robot contract, not inside it: the
 * app otherwise talks to the robot only through rosbridge. See
 * docs/open-questions.md.
 */

type PiCamera = {
  serial: string
  min_c?: number
  max_c?: number
  center_c?: number
  calibration?: string
}

type PiAnalysis = {
  serial: string
  ambient_c: number
  person_like: number
  people_source: string
  people: { x: number; y: number; width: number; height: number; score: number }[]
  hotspots: {
    kind: ThermalHotspotKind
    new: boolean
    center: [number, number]
    area_fraction: number
    mean_c: number
    max_c: number
  }[]
  zones_c: number[][]
}

type PiCameraWithSize = PiCamera & { resolution?: [number, number] }

export class PiThermalFeed implements ThermalFeed {
  readonly source: string
  private state: ThermalState = { status: 'connecting', cameras: [], receivedAt: null }
  private listeners = new Set<() => void>()
  private timer: number | null = null
  private polling = false

  constructor(baseUrl: string) {
    this.source = baseUrl.replace(/\/+$/, '')
  }

  getState = (): ThermalState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  pictureUrl(serial: string, kind: ThermalPictureKind): string {
    return `${this.source}/cam/${encodeURIComponent(serial)}/${kind}.jpg`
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
      const [cameras, analyses] = await Promise.all([
        this.get<PiCameraWithSize[]>('/api/cameras'),
        this.get<PiAnalysis[]>('/api/analysis'),
      ])
      this.set({
        status: 'live',
        cameras: cameras.flatMap((camera) => {
          const analysis = analyses.find((a) => a.serial === camera.serial)
          return analysis ? [toCamera(camera, analysis)] : []
        }),
        receivedAt: Date.now(),
      })
    } catch {
      // Keep the last readings: the screen greys them out and shows their age.
      if (this.state.status !== 'lost') this.set({ ...this.state, status: 'lost' })
    } finally {
      this.polling = false
    }
  }

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(this.source + path, { signal: AbortSignal.timeout(STALE_AFTER_MS) })
    if (!response.ok) throw new Error(`${path}: ${response.status}`)
    return (await response.json()) as T
  }

  private set(next: ThermalState): void {
    this.state = next
    for (const listener of this.listeners) listener()
  }
}

function toCamera(camera: PiCameraWithSize, analysis: PiAnalysis): ThermalCamera {
  const [width, height] = camera.resolution ?? [1, 1]
  return {
    serial: camera.serial,
    roomTemp: analysis.ambient_c,
    minTemp: camera.min_c ?? analysis.ambient_c,
    maxTemp: camera.max_c ?? analysis.ambient_c,
    centreTemp: camera.center_c ?? analysis.ambient_c,
    calibrated: camera.calibration === 'shutter',
    people: analysis.people.map((p) => ({
      centre: { x: (p.x + p.width / 2) / width, y: (p.y + p.height / 2) / height },
      box: { x: p.x / width, y: p.y / height, w: p.width / width, h: p.height / height },
      confidence: p.score,
    })),
    peopleFromModel: analysis.people_source === 'model',
    warmBodies: analysis.person_like,
    hotspots: analysis.hotspots.map((h) => ({
      kind: h.kind,
      isNew: h.new,
      centre: { x: h.center[0], y: h.center[1] },
      areaFraction: h.area_fraction,
      meanTemp: h.mean_c,
      maxTemp: h.max_c,
    })),
    zones: analysis.zones_c,
  }
}
