import { BridgeRobotLink } from './BridgeRobotLink'
import { decodeCells, toPerson, type PiMapReading } from './PiMapRobotLink'
import { gridBounds } from './occupancy'
import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import { BRIDGE_RECONNECT_MS } from '../config'

type Event = PiMapReading & {
  type: string
  localized: boolean
  stale: boolean
  active: boolean
  id: string
  origin_rad?: number
}

export class ScoutRobotLink implements RobotLink {
  readonly capabilities = {
    canDrive: true,
    label: 'SCOUT',
    thermalOnRobot: true,
  }
  private bridge: BridgeRobotLink
  private socket?: WebSocket
  private timer?: ReturnType<typeof setTimeout>
  private timeout?: ReturnType<typeof setTimeout>
  private listeners = new Set<() => void>()
  private state: RobotState | null = null
  private map: FloorMapData | null = null
  private status: RobotState['mapStatus'] = 'Stale'
  private session = ''
  private pending = ''
  private held = false
  private blocked = false
  private angle = 0
  private position?: PiMapReading['pose']
  private trail: [number, number][] = []

  constructor(
    control: string,
    private url: string,
  ) {
    this.bridge = new BridgeRobotLink(control)
    this.bridge.subscribe(() => this.refresh())
  }
  getState() {
    return this.state
  }
  getMap(floor: FloorId) {
    return floor === '1' ? this.map : null
  }
  getFloors(): FloorId[] {
    return ['1']
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  drive(cmd: DriveCommand) {
    this.held = !!(cmd.forward || cmd.turn)
    if (!this.held) this.blocked = false
    if (this.state?.signal === 'lost' || !this.state) {
      this.blocked = this.held
      return
    }
    if (!this.blocked) this.bridge.drive(cmd)
  }
  stop() {
    this.blocked = this.held
    this.bridge.stop()
  }
  setFloor() {}
  returnHome() {}
  startScan() {
    const id = this.bridge.startScan()
    this.command({ action: 'start', id })
    return id
  }
  endScan() {
    this.stop()
    this.bridge.endScan()
    this.command({ action: 'end', id: this.session })
  }
  private command(data: object) {
    this.pending = JSON.stringify(data)
    this.flush()
  }
  private flush() {
    if (this.socket?.readyState === 1 && this.pending) {
      this.socket.send(this.pending)
      this.pending = ''
    }
  }
  connect() {
    this.bridge.connect()
    this.open()
  }
  disconnect() {
    clearTimeout(this.timer)
    clearTimeout(this.timeout)
    const ws = this.socket
    this.socket = undefined
    ws?.close()
    this.bridge.disconnect()
    this.blocked = this.held
  }
  private open() {
    if (this.socket) return
    const retry = () => {
      this.timer = setTimeout(() => this.open(), BRIDGE_RECONNECT_MS)
    }
    let ws: WebSocket
    try {
      ws = new WebSocket(this.url)
    } catch {
      retry()
      return
    }
    this.socket = ws
    const arm = () => {
      clearTimeout(this.timeout)
      this.timeout = setTimeout(() => ws.close(), 4000)
    }
    arm()
    ws.onopen = () => this.flush()
    ws.onmessage = (e) => {
      if (ws !== this.socket) return
      try {
        const event: Event = JSON.parse(e.data)
        if (event.type === 'status' && this.status !== 'Ended') arm()
        this.receive(event)
      } catch {
        ws.close()
      }
    }
    ws.onclose = () => {
      if (ws !== this.socket) return
      clearTimeout(this.timeout)
      this.socket = undefined
      this.status = 'Stale'
      this.refresh()
      retry()
    }
  }
  // Express overlays in the grid axes, retaining the bottom-left origin.
  private point(x: number, y: number) {
    const o = this.map?.occupancy?.origin ?? { x: 0, y: 0 }
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle)
    return {
      x: o.x + c * (x - o.x) + s * (y - o.y),
      y: o.y - s * (x - o.x) + c * (y - o.y),
    }
  }
  private receive(e: Event) {
    if (e.type === 'session') {
      if (e.id !== this.session) {
        this.session = e.id
        this.map = null
        this.position = undefined
        this.trail = []
        this.status = 'Stale'
      }
      if (!e.active) {
        this.status = 'Ended'
        clearTimeout(this.timeout)
      }
    }
    if (e.type === 'status' && this.status !== 'Ended')
      this.status = e.stale ? 'Stale' : e.localized ? 'Live' : 'Pose lost'
    if (
      e.type === 'map' &&
      e.cells_base64 &&
      e.width &&
      e.height &&
      e.origin_m &&
      e.resolution_m
    ) {
      const data = decodeCells(e.cells_base64)
      if (data.length !== e.width * e.height) throw Error('grid size')
      const occupancy = {
        data,
        width: e.width,
        height: e.height,
        resolution: e.resolution_m,
        origin: e.origin_m,
      }
      this.angle = e.origin_rad ?? 0
      this.map = {
        floor: '1',
        occupancy,
        bounds: gridBounds(occupancy),
        walls: [],
        guessedWalls: [],
        explored: [],
        unexplored: [],
        stairs: [],
        heat: [],
        coverage: 'partial',
        people: this.map?.people ?? [],
        breadcrumbs: [],
      }
    }
    if (e.pose) this.position = e.pose
    if (e.trail_m) this.trail = e.trail_m
    if (this.map && (e.pose || e.type === 'map'))
      this.map = {
        ...this.map,
        breadcrumbs: this.trail.map(([x, y]) => this.point(x, y)),
      }
    if (this.map && e.people)
      this.map = { ...this.map, people: e.people.map(toPerson) }
    this.refresh()
  }
  private refresh() {
    const control = this.bridge.getState()
    if (!control || control.signal === 'lost') this.blocked = this.held
    const p = this.position
    const pose = p
      ? { ...this.point(p.x_m, p.y_m), theta: p.heading_rad - this.angle }
      : { x: 0, y: 0, theta: 0 }
    this.state = {
      pose,
      floor: '1',
      signal: control?.signal ?? 'lost',
      robotBattery: control?.robotBattery ?? null,
      thermalBattery: null,
      hottestTemp: null,
      lastUpdate: control?.lastUpdate ?? 0,
      lifted: false,
      mapStatus: this.status,
      mapping: this.status === 'Live',
    }
    for (const fn of this.listeners) fn()
  }
}
