import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import { gridBounds } from './occupancy'
import { toOccupancyGrid, toPose, type RosOccupancyGrid, type RosPoseWithCovariance } from './rosMessages'
import mapStart from '../../../../robot/mock/fixtures/detailed/map.sample.json'
import mapRevealed from '../../../../robot/mock/fixtures/detailed/map.revealed.json'
import poseFixture from '../../../../robot/mock/fixtures/pose.sample.json'
import { log } from '../lib/log'

/**
 * The robot feed, replayed inside the browser.
 *
 * Same fixtures and same trajectory as robot/mock/server.py, and the same
 * conversions as the live link — but with no server, no Python and no network.
 * That is the point: a demo that needs a laptop running a process in another
 * terminal is a demo that fails in the room. This one runs from the deployed
 * build on an iPad with nothing else switched on.
 *
 * It loops, because a panel exam lasts longer than 24 seconds.
 */

const REPLAY_SECONDS = 24
/** The server reveals the unknown corner at 16 s; so does this. */
const REVEAL_AT = 16
const PUBLISH_MS = 200

export class RecordedRobotLink implements RobotLink {
  readonly capabilities = {
    canDrive: false,
    label: 'Recorded feed',
    detail: 'The robot side’s replay, playing inside the app',
  }

  private listeners = new Set<() => void>()
  private timer: number | null = null
  private startedAt = 0
  private state: RobotState | null = null
  private map: FloorMapData | null = null
  private revealed = false

  connect(): void {
    if (this.timer !== null) return
    this.startedAt = Date.now()
    this.publish()
    this.timer = window.setInterval(() => this.publish(), PUBLISH_MS)
  }

  disconnect(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  private publish(): void {
    const elapsed = ((Date.now() - this.startedAt) / 1000) % REPLAY_SECONDS
    const shouldReveal = elapsed >= REVEAL_AT

    if (!this.map || shouldReveal !== this.revealed) {
      const source = (shouldReveal ? mapRevealed : mapStart) as { msg: RosOccupancyGrid }
      const occupancy = toOccupancyGrid(source.msg)
      this.map = {
        floor: '1',
        occupancy,
        bounds: gridBounds(occupancy),
        explored: [],
        walls: [],
        guessedWalls: [],
        unexplored: [],
        stairs: [],
        breadcrumbs: [],
        heat: [],
        coverage: 'partial',
      }
      this.revealed = shouldReveal
    }

    // The server's trajectory: north for 8 s, turn in place for 4 s, east for 12 s.
    const pose = { ...(poseFixture as { msg: RosPoseWithCovariance }).msg }
    const y = 0.25 + Math.min(elapsed, 8) / 8
    const turn = Math.min(Math.max(elapsed - 8, 0), 4) / 4
    const yaw = ((1 - turn) * Math.PI) / 2
    const x = 0.75 + (2 * Math.min(Math.max(elapsed - 12, 0), 12)) / 12
    const placed: RosPoseWithCovariance = {
      ...pose,
      pose: {
        ...pose.pose,
        pose: {
          position: { x, y, z: 0 },
          orientation: { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) },
        },
      },
    }

    const breadcrumbs = this.map?.breadcrumbs ?? []
    const point = { x, y }
    const last = breadcrumbs[breadcrumbs.length - 1]
    if (!last || Math.hypot(last.x - x, last.y - y) > 0.1) {
      // Trail resets with the loop, so it never grows without end.
      this.map = {
        ...this.map!,
        breadcrumbs: elapsed < PUBLISH_MS / 1000 ? [point] : [...breadcrumbs, point],
      }
    }

    this.state = {
      pose: toPose(placed),
      floor: '1',
      robotBattery: null,
      thermalBattery: null,
      signal: 'strong',
      mapping: true,
      hottestTemp: null,
      lastUpdate: Date.now(),
      lifted: false,
    }
    this.emit()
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

  // A recording has no robot on the other end. Saying so is the honest
  // behaviour; pretending to drive would be worse than refusing.
  drive(_command: DriveCommand): void {
    log('demo.drive-ignored')
  }
  stop(): void {
    log('demo.stop-ignored')
  }
  setFloor(_floor: FloorId): void {}
  returnHome(): void {
    log('demo.returnHome-ignored')
  }
  startScan(): string {
    this.startedAt = Date.now()
    return `recorded-${Date.now()}`
  }
  endScan(): void {}

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
