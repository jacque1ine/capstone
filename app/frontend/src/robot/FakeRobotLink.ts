import type { RobotLink } from './RobotLink'
import { fakeFloors, fakeMapFor, fakeWallsFor } from './fakeMap'
import { circleHitsWall } from './occupancy'
import type { DriveCommand, FloorId, FloorMapData, OccupancyGrid, RobotState } from './types'
import { log } from '../lib/log'
import { FAKE_PUBLISH_MS, FAKE_ROBOT_START, FAKE_TURN_RATE, ROBOT_RADIUS_M } from '../config'

type FakeRobotStart = Pick<RobotState, 'pose' | 'floor' | 'robotBattery' | 'thermalBattery' | 'hottestTemp'>

/**
 * A robot that only exists in the browser. Drives, maps, drains its batteries
 * and can be made to drop its link, so every screen and every state can be
 * built and tested before rosbridge exists (dev-plan Phase 2).
 *
 * It publishes at 10 Hz, above the >= 5 Hz display target in specs.md 9.
 */
export class FakeRobotLink implements RobotLink {
  readonly capabilities: NonNullable<RobotLink['capabilities']> = {
    canDrive: true,
    label: 'Simulated robot',
    detail: 'Made-up house: drives, maps and can lose its link',
  }

  private state: RobotState
  private maps = new Map<FloorId, FloorMapData>()
  private listeners = new Set<() => void>()
  private timer: number | null = null
  private command: DriveCommand | null = null
  private scanId: string | null = null

  constructor(start: FakeRobotStart = FAKE_ROBOT_START) {
    this.state = {
      pose: { ...start.pose },
      floor: start.floor,
      robotBattery: start.robotBattery,
      thermalBattery: start.thermalBattery,
      signal: 'strong',
      mapping: true,
      hottestTemp: start.hottestTemp,
      lastUpdate: Date.now(),
      lifted: false,
    }
    for (const floor of fakeFloors) {
      const map = fakeMapFor(floor)
      if (map) this.maps.set(floor, map)
    }
  }

  connect(): void {
    if (this.timer !== null) return
    this.timer = window.setInterval(() => this.tick(), FAKE_PUBLISH_MS)
  }

  disconnect(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  getState(): RobotState | null {
    return this.state
  }

  getMap(floor: FloorId): FloorMapData | null {
    return this.maps.get(floor) ?? null
  }

  getFloors(): FloorId[] {
    return fakeFloors
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  drive(command: DriveCommand): void {
    this.command = command
    log('cmd.drive', { ...command })
  }

  stop(): void {
    this.command = null
    log('cmd.stop')
  }

  setFloor(floor: FloorId): void {
    this.state = { ...this.state, floor, lifted: false }
    if (!this.maps.has(floor)) {
      const map = fakeMapFor(floor)
      if (map) this.maps.set(floor, map)
    }
    log('cmd.setFloor', { floor })
    this.emit()
  }

  returnHome(x: number, y: number, floor: FloorId): void {
    log('cmd.returnHome', { x, y, floor })
  }

  startScan(): string {
    this.scanId = `scan-${new Date().toISOString().replace(/[:.]/g, '-')}`
    log('scan.start', { scanId: this.scanId })
    return this.scanId
  }

  endScan(): void {
    log('scan.end', { scanId: this.scanId })
    this.scanId = null
    this.maps.clear() // nothing is kept after a scan ends
    this.emit()
  }

  // --- test handles, used by the dev controls and by usability runs ---

  /** Drop or restore the link, to exercise the signal-lost state. */
  setSignal(signal: RobotState['signal']): void {
    this.state = { ...this.state, signal, mapping: signal !== 'lost' }
    if (signal === 'lost') this.command = null // the robot stops; it does not drive Home
    log('link', { signal })
    this.emit()
  }

  setBattery(robotBattery: number, thermalBattery = this.state.thermalBattery): void {
    this.state = { ...this.state, robotBattery, thermalBattery }
    this.emit()
  }

  /** The robot reports it was picked up, so the app can ask which floor it is on. */
  setLifted(lifted: boolean): void {
    this.state = { ...this.state, lifted }
    this.emit()
  }

  private tick(): void {
    if (this.state.signal === 'lost') {
      // The map freezes: lastUpdate stops moving, so the age on screen counts up.
      this.emit()
      return
    }

    let pose = this.state.pose
    if (this.command) {
      const dt = FAKE_PUBLISH_MS / 1000
      const theta = pose.theta + this.command.turn * FAKE_TURN_RATE * dt
      const distance = this.command.forward * this.command.speedLimit * dt
      const walls = fakeWallsFor(this.state.floor)
      pose = { ...moveAgainstWalls(walls, pose.x, pose.y, Math.cos(theta) * distance, Math.sin(theta) * distance), theta }
    }

    this.state = {
      ...this.state,
      pose,
      lastUpdate: Date.now(),
    }
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

/**
 * Moves in steps no longer than a grid cell, so it cannot hop a thin wall, and
 * slides along a wall it meets instead of stopping dead. A robot set down
 * overlapping a wall moves freely until it is clear, so it is never stuck.
 */
function moveAgainstWalls(walls: OccupancyGrid | null, x: number, y: number, dx: number, dy: number) {
  const blocked = (px: number, py: number) => walls !== null && circleHitsWall(walls, px, py, ROBOT_RADIUS_M)
  if (!walls || blocked(x, y)) return { x: x + dx, y: y + dy }

  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / walls.resolution))
  const stepX = dx / steps
  const stepY = dy / steps
  for (let i = 0; i < steps; i++) {
    if (!blocked(x + stepX, y + stepY)) {
      x += stepX
      y += stepY
    } else if (!blocked(x + stepX, y)) {
      x += stepX
    } else if (!blocked(x, y + stepY)) {
      y += stepY
    } else {
      break
    }
  }
  return { x, y }
}
