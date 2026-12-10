import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import {
  stampMs,
  toFloorMap,
  toPose,
  type PublishFrame,
  type RosOccupancyGrid,
  type RosPoseWithCovariance,
} from './rosMessages'
import { log } from '../lib/log'

/** Read-only rosbridge subscriptions for a map and a pose. */
export class FeedRobotLink implements RobotLink {
  readonly capabilities = {
    canDrive: false,
    label: 'Live feed',
    detail: 'Read-only: driving needs the robot-side watchdog',
  }

  private socket: WebSocket | null = null
  private listeners = new Set<() => void>()
  private state: RobotState | null = null
  private map: FloorMapData | null = null
  private connected = false
  private reconnectTimer: number | null = null

  /** Messages seen in the last second, so the preview can show the real rate. */
  private stamps: { map: number[]; pose: number[] } = { map: [], pose: [] }

  constructor(
    private readonly url: string,
    private readonly topics: { map: string; pose: string } = { map: '/map', pose: '/pose' },
  ) {}

  connect(): void {
    if (this.socket || this.reconnectTimer !== null) return
    log('feed.connect', { url: this.url })
    let socket: WebSocket
    try {
      socket = new WebSocket(this.url)
    } catch {
      // A blocked or invalid URL fails before the browser installs socket handlers.
      this.setConnected(false)
      return
    }
    this.socket = socket

    socket.onopen = () => {
      if (this.socket !== socket) return
      for (const topic of [this.topics.map, this.topics.pose]) {
        socket.send(JSON.stringify({ op: 'subscribe', topic }))
      }
      this.setConnected(true)
    }

    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.receive(event.data)
    }

    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null
        this.connect()
      }, 2000)
      this.setConnected(false)
    }

    socket.onerror = () => {
      if (this.socket === socket) this.setConnected(false)
    }
  }

  disconnect(): void {
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    const socket = this.socket
    this.socket = null
    socket?.close()
    this.setConnected(false)
  }

  private setConnected(connected: boolean): void {
    if (this.connected === connected) return
    this.connected = connected
    if (this.state) {
      this.state = { ...this.state, signal: connected ? 'strong' : 'lost', mapping: connected }
    }
    this.emit()
  }

  private receive(raw: unknown): void {
    if (typeof raw !== 'string') return
    let frame: PublishFrame<unknown>
    try {
      frame = JSON.parse(raw)
    } catch {
      return
    }
    if (frame?.op !== 'publish' || !frame.msg) return

    const now = Date.now()

    if (frame.topic === this.topics.map) {
      this.map = toFloorMap(frame.msg as RosOccupancyGrid, '1')
      this.recent('map', now).push(now)
      this.state = { ...(this.state ?? this.base(now)), lastUpdate: now }
      this.emit()
      return
    }

    if (frame.topic === this.topics.pose) {
      const msg = frame.msg as RosPoseWithCovariance
      this.recent('pose', now).push(now)
      this.state = {
        ...(this.state ?? this.base(now)),
        pose: toPose(msg),
        lastUpdate: now,
        stamp: stampMs(msg.header),
      }
      this.emit()
    }
  }

  private base(now: number): RobotState {
    return {
      pose: { x: 0, y: 0, theta: 0 },
      floor: '1',
      robotBattery: null,
      thermalBattery: null,
      signal: this.connected ? 'strong' : 'lost',
      mapping: this.connected,
      hottestTemp: null,
      lastUpdate: now,
      lifted: false,
    }
  }

  private recent(kind: 'map' | 'pose', now: number): number[] {
    const times = this.stamps[kind]
    while (times.length && now - times[0] > 1000) times.shift()
    return times
  }

  /** Messages a second, measured, for the preview's readout. */
  rates(): { map: number; pose: number } {
    const now = Date.now()
    return { map: this.recent('map', now).length, pose: this.recent('pose', now).length }
  }

  isConnected(): boolean {
    return this.connected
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
    log('feed.drive-refused')
  }
  stop(): void {
    log('feed.stop-refused')
  }
  setFloor(_floor: FloorId): void {}
  returnHome(): void {
    log('feed.returnHome-refused')
  }
  startScan(): string {
    return `feed-${Date.now()}`
  }
  endScan(): void {
    this.map = null
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
