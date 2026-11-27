import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import { gridBounds } from './occupancy'
import {
  stampMs,
  toOccupancyGrid,
  toPose,
  type PublishFrame,
  type RosOccupancyGrid,
  type RosPoseWithCovariance,
} from './rosMessages'
import { log } from '../lib/log'

/**
 * A read-only link to a websocket feed of ROS messages.
 *
 * Built for Annie's replay server (robot/mock/server.py), which publishes
 * `/map` at 1 Hz and `/pose` at 5 Hz in rosbridge's publish frames. The same
 * client works against real rosbridge for these two topics, since the wire
 * shape is the same — what rosbridge adds on top is CBOR, throttling and the
 * other direction, which this link does not use.
 *
 * Read-only on purpose. It cannot drive, stop or send the robot home: those
 * belong to Phase 4, behind the robot-side watchdog, and a link that quietly
 * accepted drive commands and dropped them would be worse than one that says
 * it cannot.
 */
export class FeedRobotLink implements RobotLink {
  private socket: WebSocket | null = null
  private listeners = new Set<() => void>()
  private state: RobotState | null = null
  private map: FloorMapData | null = null
  private connected = false
  private closedByUs = false
  private reconnectTimer: number | null = null

  /** Messages seen in the last second, so the preview can show the real rate. */
  private stamps: { map: number[]; pose: number[] } = { map: [], pose: [] }

  constructor(
    private readonly url: string,
    private readonly topics: { map: string; pose: string } = { map: '/map', pose: '/pose' },
  ) {}

  connect(): void {
    this.closedByUs = false
    log('feed.connect', { url: this.url })
    const socket = new WebSocket(this.url)
    this.socket = socket

    socket.onopen = () => {
      if (this.socket !== socket) return // superseded while connecting
      this.connected = true
      for (const topic of [this.topics.map, this.topics.pose]) {
        socket.send(JSON.stringify({ op: 'subscribe', topic }))
      }
      this.emit()
    }

    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.receive(event.data)
    }

    socket.onclose = () => {
      // A socket we have already replaced: its close event arrives after the
      // new one exists, and acting on it would start a second feed alongside
      // the live one. (React's StrictMode mounts twice in development, which
      // is exactly how this showed up: every rate doubled.)
      if (this.socket !== socket) return
      this.connected = false
      this.emit()
      // specs.md 4: back within 5 s of the network returning.
      if (!this.closedByUs && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null
          this.connect()
        }, 2000)
      }
    }

    socket.onerror = () => {
      if (this.socket !== socket) return
      this.connected = false
      this.emit()
    }
  }

  disconnect(): void {
    this.closedByUs = true
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.socket?.close()
    this.socket = null
    this.connected = false
  }

  private receive(raw: unknown): void {
    if (typeof raw !== 'string') return
    let frame: PublishFrame<unknown>
    try {
      frame = JSON.parse(raw)
    } catch {
      return
    }
    if (frame.op !== 'publish') return

    const now = Date.now()

    if (frame.topic === this.topics.map) {
      const msg = frame.msg as RosOccupancyGrid
      const occupancy = toOccupancyGrid(msg)
      this.map = {
        floor: '1',
        occupancy,
        bounds: gridBounds(occupancy),
        // A grid carries no shapes: no stairs, no breadcrumbs, no heat. The
        // app draws what it has rather than inventing the rest.
        explored: [],
        walls: [],
        guessedWalls: [],
        unexplored: [],
        stairs: [],
        breadcrumbs: [],
        heat: [],
        coverage: 'partial',
      }
      this.note('map', now)
      this.state = { ...this.base(now), ...this.state, lastUpdate: now }
      this.emit()
      return
    }

    if (frame.topic === this.topics.pose) {
      const msg = frame.msg as RosPoseWithCovariance
      this.note('pose', now)
      this.state = {
        ...this.base(now),
        ...this.state,
        pose: toPose(msg),
        lastUpdate: now,
        /** The feed's own clock, for comparing against ours. */
        stamp: stampMs(msg.header),
      } as RobotState
      this.emit()
    }
  }

  private base(now: number): RobotState {
    return {
      pose: { x: 0, y: 0, theta: 0 },
      floor: '1',
      // The feed carries no battery and no thermal camera. Reporting 0 would
      // read as "flat"; these say "not reported" and the UI shows a dash.
      robotBattery: null,
      thermalBattery: null,
      signal: this.connected ? 'strong' : 'lost',
      mapping: this.connected,
      hottestTemp: null,
      lastUpdate: now,
      lifted: false,
    }
  }

  private note(kind: 'map' | 'pose', now: number): void {
    const times = this.stamps[kind]
    times.push(now)
    while (times.length && now - times[0] > 1000) times.shift()
  }

  /** Messages a second, measured, for the preview's readout. */
  rates(): { map: number; pose: number } {
    return { map: this.stamps.map.length, pose: this.stamps.pose.length }
  }

  isConnected(): boolean {
    return this.connected
  }

  getState(): RobotState | null {
    return this.state ? { ...this.state, signal: this.connected ? this.state.signal : 'lost' } : null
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

  // --- not available on a read-only feed ---------------------------------

  drive(_command: DriveCommand): void {
    throw new Error('This feed is read-only: driving arrives in Phase 4, with the robot-side watchdog.')
  }
  stop(): void {
    throw new Error('This feed is read-only: STOP needs a robot that can receive it.')
  }
  setFloor(_floor: FloorId): void {}
  returnHome(): void {
    throw new Error('This feed is read-only.')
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
