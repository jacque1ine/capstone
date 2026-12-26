import { PollingFeed } from './PollingFeed'
import { gridBounds } from './occupancy'
import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, OccupancyGrid, PersonMark, RobotState } from './types'
import { log } from '../lib/log'

/** What the Pi's mapping service sends from /api/map/grid. Metres, radians, seconds. */
export type PiMapReading = {
  status?: 'starting' | 'ok' | string
  resolution_m?: number
  width?: number
  height?: number
  origin_m?: { x: number; y: number }
  /** width * height signed bytes, row-major from the bottom-left: -1 unknown, 0 free, 100 wall. */
  cells_base64?: string
  pose?: { x_m: number; y_m: number; heading_rad: number }
  trail_m?: [number, number][]
  people?: {
    id: number
    x_m: number
    y_m: number
    sources: string[]
    located?: boolean
    in_view: boolean
    seen_s_ago: number
    breathing_per_min?: number
  }[]
  /** Seconds since the Pi last updated the map: grows if the lidar stalls. */
  age_s?: number
}

type FeedState = { status: 'connecting' | 'live' | 'lost'; reading: PiMapReading | null; receivedAt: number | null }

class PiMapFeed extends PollingFeed<FeedState> {
  constructor(baseUrl: string) {
    super(baseUrl, { status: 'connecting', reading: null, receivedAt: null })
  }

  protected async read(signal: AbortSignal): Promise<FeedState> {
    const reading = await this.getJson<PiMapReading>('/api/map/grid', signal)
    return { status: 'live', reading, receivedAt: Date.now() }
  }
}

/**
 * The map the Raspberry Pi builds from the RPLIDAR, with the people its
 * thermal camera and radar have found marked on it. Read-only: the Pi does
 * not drive the robot.
 */
export class PiMapRobotLink implements RobotLink {
  readonly capabilities = {
    canDrive: false,
    label: 'Pi lidar map',
    detail: 'Read-only: the Pi maps, it does not drive',
    thermalOnRobot: true,
  }

  private readonly feed: PiMapFeed
  private listeners = new Set<() => void>()
  private unsubscribe: (() => void) | null = null
  private state: RobotState | null = null
  private map: FloorMapData | null = null
  private cells = ''

  constructor(baseUrl: string) {
    this.feed = new PiMapFeed(baseUrl)
  }

  connect(): void {
    if (this.unsubscribe) return
    log('pimap.connect', { url: this.feed.source })
    this.unsubscribe = this.feed.subscribe(() => this.receive())
    this.feed.connect()
  }

  disconnect(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.feed.disconnect()
  }

  private receive(): void {
    const { status, reading, receivedAt } = this.feed.getState()
    if (status !== 'live' || !reading || receivedAt === null) {
      if (this.state) this.state = { ...this.state, signal: 'lost', mapping: false }
      this.emit()
      return
    }

    const lastUpdate = receivedAt - (reading.age_s ?? 0) * 1000
    const pose = reading.pose
      ? { x: reading.pose.x_m, y: reading.pose.y_m, theta: reading.pose.heading_rad }
      : (this.state?.pose ?? { x: 0, y: 0, theta: 0 })
    this.state = {
      pose,
      floor: '1',
      robotBattery: null,
      thermalBattery: null,
      signal: 'strong',
      mapping: reading.status === 'ok',
      hottestTemp: null,
      lastUpdate,
      lifted: false,
    }

    const occupancy = this.occupancy(reading)
    if (occupancy) {
      this.map = {
        floor: '1',
        occupancy,
        bounds: gridBounds(occupancy),
        explored: [],
        walls: [],
        guessedWalls: [],
        unexplored: [],
        stairs: [],
        breadcrumbs: (reading.trail_m ?? []).map(([x, y]) => ({ x, y })),
        heat: [],
        people: (reading.people ?? []).map(toPerson),
        coverage: 'partial',
      }
    }
    this.emit()
  }

  /** Decode the grid only when its cells change, so the map is not repainted on every poll. */
  private occupancy(reading: PiMapReading): OccupancyGrid | null {
    const { cells_base64: cells, width, height, resolution_m: resolution, origin_m: origin } = reading
    if (!cells || !width || !height || !resolution || !origin) return null
    const previous = this.map?.occupancy
    if (
      previous &&
      cells === this.cells &&
      previous.width === width &&
      previous.height === height &&
      previous.origin.x === origin.x &&
      previous.origin.y === origin.y
    ) {
      return previous
    }
    const data = decodeCells(cells)
    if (data.length !== width * height) return null
    this.cells = cells
    return { width, height, resolution, origin: { x: origin.x, y: origin.y }, data }
  }

  getState(): RobotState | null {
    return this.state
  }

  getMap(floor: FloorId): FloorMapData | null {
    return floor === '1' ? this.map : null
  }

  getFloors(): FloorId[] {
    return ['1']
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  drive(_command: DriveCommand): void {
    log('pimap.drive-refused')
  }
  stop(): void {
    log('pimap.stop-refused')
  }
  setFloor(_floor: FloorId): void {}
  returnHome(): void {
    log('pimap.returnHome-refused')
  }

  startScan(): string {
    this.resetMap()
    return `pimap-${Date.now()}`
  }

  /** No map is kept after a scan: clear it here and on the Pi. */
  endScan(): void {
    this.resetMap()
  }

  private resetMap(): void {
    this.map = null
    this.cells = ''
    void fetch(`${this.feed.source}/api/map/reset`, { method: 'POST' }).catch(() => {
      log('pimap.reset-failed')
    })
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

export function decodeCells(base64: string): Int8Array {
  const binary = atob(base64)
  const data = new Int8Array(binary.length)
  for (let i = 0; i < binary.length; i++) data[i] = (binary.charCodeAt(i) << 24) >> 24
  return data
}

export function toPerson(p: NonNullable<PiMapReading['people']>[number]): PersonMark {
  return {
    id: p.id,
    x: p.x_m,
    y: p.y_m,
    seenBy: p.sources.filter((s): s is 'camera' | 'radar' => s === 'camera' || s === 'radar'),
    located: p.located ?? true,
    inView: p.in_view,
    seenAgo: p.seen_s_ago,
    breathing: p.breathing_per_min ?? null,
  }
}
