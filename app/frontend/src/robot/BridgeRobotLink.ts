import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, Pose, RobotState } from './types'
import { log } from '../lib/log'
import {
  BRIDGE_BREADCRUMB_SPACING_M,
  BRIDGE_HOTTEST_TEMP_PLACEHOLDER,
  BRIDGE_MAP_MARGIN_M,
  BRIDGE_RECONNECT_MS,
  BRIDGE_TURN_RATE,
  STALE_AFTER_MS,
} from '../config'

/**
 * A link to a robot over a rosbridge-style WebSocket, without roslibjs.
 *
 * Today this drives the Waveshare UGV01 through ugv01/bridge/bridge.py, which
 * publishes /pose, /odom and /battery_state and listens to /cmd_vel and
 * /scout/stop, with the same message shapes as ROS 2. The messages follow the
 * rosbridge protocol (advertise, subscribe, publish), so the same link can be
 * pointed at the TurtleBot's rosbridge once its topic names are confirmed.
 *
 * Hard rules kept here:
 *  - drive() sends one /cmd_vel per call. The joystick calls it about 10 times
 *    a second while held, then once with zeros on release. The bridge's
 *    watchdog stops the robot when commands stop, so a lost zero is harmless.
 *  - stop() is its own command (/scout/stop), separate from driving.
 *
 * The UGV01 has no SLAM, so the map is only where the robot has driven
 * (breadcrumbs) until the ultrasonic map exists. Return Home is not supported.
 */

export type SocketLike = {
  readyState: number
  send(data: string): void
  close(): void
  onopen: ((ev: unknown) => void) | null
  onclose: ((ev: unknown) => void) | null
  onerror: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
}

const OPEN = 1

const TOPICS = {
  pose: { topic: '/pose', type: 'geometry_msgs/msg/PoseWithCovarianceStamped' },
  battery: { topic: '/battery_state', type: 'sensor_msgs/msg/BatteryState' },
  cmdVel: { topic: '/cmd_vel', type: 'geometry_msgs/msg/Twist' },
  stop: { topic: '/scout/stop', type: 'std_msgs/msg/Empty' },
} as const

type Point = { x: number; y: number }

export class BridgeRobotLink implements RobotLink {
  readonly capabilities = {
    canDrive: true,
    label: 'UGV01 robot',
    detail: 'The real robot, driven through the bridge on the laptop.',
    thermalOnRobot: true,
  }
  private socket: SocketLike | null = null
  private listeners = new Set<() => void>()
  private state: RobotState | null = null
  private floor: FloorId = '1'
  private crumbs = new Map<FloorId, Point[]>()
  private scanId: string | null = null
  private wanted = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private signalTimer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly url: string,
    private readonly openSocket: (url: string) => SocketLike = (u) => new WebSocket(u) as unknown as SocketLike,
  ) {}

  connect(): void {
    this.wanted = true
    this.open()
    // Re-check freshness twice a second, so "lost" shows even when no message arrives.
    if (this.signalTimer === null) this.signalTimer = setInterval(() => this.refreshSignal(), 500)
  }

  disconnect(): void {
    this.wanted = false
    if (this.retryTimer !== null) clearTimeout(this.retryTimer)
    if (this.signalTimer !== null) clearInterval(this.signalTimer)
    this.retryTimer = this.signalTimer = null
    this.socket?.close()
    this.socket = null
  }

  getState(): RobotState | null {
    return this.state
  }

  getMap(floor: FloorId): FloorMapData | null {
    const breadcrumbs = this.crumbs.get(floor)
    if (!breadcrumbs || breadcrumbs.length === 0) return null
    const pose = floor === this.floor ? this.state?.pose : undefined
    const pts = pose ? [...breadcrumbs, pose] : breadcrumbs
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const m = BRIDGE_MAP_MARGIN_M
    const x = Math.min(...xs) - m
    const y = Math.min(...ys) - m
    return {
      floor,
      bounds: { x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y },
      explored: [],
      walls: [],
      guessedWalls: [],
      unexplored: [],
      stairs: [],
      breadcrumbs,
      heat: [],
      coverage: 'partial',
    }
  }

  getFloors(): FloorId[] {
    return [this.floor]
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  drive(command: DriveCommand): void {
    const linear = command.forward * command.speedLimit
    const angular = command.turn * BRIDGE_TURN_RATE
    this.publish(TOPICS.cmdVel.topic, {
      linear: { x: linear, y: 0, z: 0 },
      angular: { x: 0, y: 0, z: angular },
    })
    log('cmd.drive', { ...command })
  }

  stop(): void {
    this.publish(TOPICS.stop.topic, {})
    log('cmd.stop')
  }

  setFloor(floor: FloorId): void {
    this.floor = floor
    if (this.state) this.state = { ...this.state, floor, lifted: false }
    log('cmd.setFloor', { floor })
    this.emit()
  }

  returnHome(x: number, y: number, floor: FloorId): void {
    // The UGV01 cannot navigate on its own yet.
    log('cmd.returnHome.unsupported', { x, y, floor })
  }

  startScan(): string {
    this.scanId = `scan-${new Date().toISOString().replace(/[:.]/g, '-')}`
    log('scan.start', { scanId: this.scanId })
    return this.scanId
  }

  endScan(): void {
    log('scan.end', { scanId: this.scanId })
    this.scanId = null
    this.crumbs.clear() // nothing is kept after a scan ends
    this.emit()
  }

  // --- WebSocket ---

  private open(): void {
    if (!this.wanted || this.socket) return
    log('bridge.connect', { url: this.url })
    let socket: SocketLike
    try {
      socket = this.openSocket(this.url)
    } catch {
      this.scheduleRetry()
      return
    }
    this.socket = socket
    // Each handler checks it still belongs to the current socket: an old socket
    // closing late (React StrictMode connects, disconnects and connects again)
    // must not knock out the new one.
    const current = () => this.socket === socket
    socket.onopen = () => {
      if (!current()) return
      for (const t of [TOPICS.cmdVel, TOPICS.stop]) this.send({ op: 'advertise', ...t })
      for (const t of [TOPICS.pose, TOPICS.battery]) this.send({ op: 'subscribe', ...t })
    }
    socket.onmessage = (ev) => {
      if (current()) this.onMessage(ev.data)
    }
    socket.onerror = () => {}
    socket.onclose = () => {
      if (!current()) return
      this.socket = null
      if (this.state) this.state = { ...this.state, signal: 'lost', mapping: false }
      log('link', { signal: 'lost' })
      this.emit()
      this.scheduleRetry()
    }
  }

  private scheduleRetry(): void {
    if (!this.wanted || this.retryTimer !== null) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.open()
    }, BRIDGE_RECONNECT_MS)
  }

  private send(message: object): void {
    if (this.socket && this.socket.readyState === OPEN) this.socket.send(JSON.stringify(message))
  }

  private publish(topic: string, msg: object): void {
    this.send({ op: 'publish', topic, msg })
  }

  private onMessage(data: unknown): void {
    let message: { op?: string; topic?: string; msg?: any }
    try {
      message = JSON.parse(String(data))
    } catch {
      return
    }
    if (message.op !== 'publish' || !message.msg) return
    if (message.topic === TOPICS.pose.topic) this.onPose(message.msg)
    else if (message.topic === TOPICS.battery.topic) this.onBattery(message.msg)
  }

  private onPose(msg: any): void {
    const p = msg?.pose?.pose
    if (!p?.position || !p?.orientation) return
    const q = p.orientation
    const pose: Pose = {
      x: p.position.x,
      y: p.position.y,
      theta: Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)),
    }
    this.state = {
      pose,
      floor: this.floor,
      robotBattery: this.state?.robotBattery ?? 0,
      // The camera's battery is not reported by the bridge or the Pi yet:
      // unknown, shown as a dash, never a made-up figure.
      thermalBattery: null,
      signal: 'strong',
      mapping: true,
      hottestTemp: BRIDGE_HOTTEST_TEMP_PLACEHOLDER,
      lastUpdate: Date.now(),
      lifted: false,
    }
    this.addCrumb(pose)
    this.emit()
  }

  private onBattery(msg: any): void {
    if (typeof msg?.percentage !== 'number' || !this.state) return
    this.state = { ...this.state, robotBattery: Math.round(msg.percentage * 100) }
    this.emit()
  }

  private addCrumb(pose: Pose): void {
    const list = this.crumbs.get(this.floor) ?? []
    const last = list[list.length - 1]
    if (!last || Math.hypot(pose.x - last.x, pose.y - last.y) >= BRIDGE_BREADCRUMB_SPACING_M) {
      list.push({ x: pose.x, y: pose.y })
      this.crumbs.set(this.floor, list)
    }
  }

  private refreshSignal(): void {
    if (!this.state || this.state.signal === 'lost') return
    if (Date.now() - this.state.lastUpdate > STALE_AFTER_MS) {
      this.state = { ...this.state, signal: 'lost', mapping: false }
      log('link', { signal: 'lost' })
      this.emit()
    }
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
