import type { RobotLink } from '../robot/RobotLink'
import { createLink, rememberSource, sourceInfo, startingSource, type SourceId } from '../robot/sources'
import type { FloorId, HomePoint } from '../robot/types'
import { SPEED, STALE_AFTER_MS } from '../robot/types'
import { log, setLogScanId } from '../lib/log'
import { navigateTo, type RouteName } from './navigation'

export type SheetName = 'none' | 'saveHome' | 'floorConfirm'

export type ScanRecord = {
  id: string
  startedAt: number
  /** Floors touched in this scan, for the Resume line. */
  floors: FloorId[]
}

export type ScoutState = {
  /** Where the data comes from: simulated, recorded or a live feed. */
  source: SourceId
  sheet: SheetName
  scan: ScanRecord | null
  /** A scan that was never ended: app crash, iPad asleep, robot reboot. */
  resumable: ScanRecord | null
  home: HomePoint | null
  selectedFloor: FloorId
  /** The map follows the robot's floor until the crew looks at another one. */
  following: boolean
  speed: 'slow' | 'fast'
}

/**
 * The scan record is the one thing that outlives a reload, so a crash mid-call
 * does not lose the trip (decisions log, 2026-11-25: recovery <= 30 s).
 * No map and no Home point is ever written to storage: nothing about the
 * inside of a private home is kept (MFIPPA).
 */
const RESUME_KEY = 'scout.scan'

function readResumable(): ScanRecord | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY)
    return raw ? (JSON.parse(raw) as ScanRecord) : null
  } catch {
    return null
  }
}

export class ScoutStore {
  /** Not readonly any more: changing source swaps the link underneath. */
  link: RobotLink
  private state: ScoutState
  private listeners = new Set<() => void>()
  private unlink: (() => void) | null = null

  constructor(link?: RobotLink, source: SourceId = startingSource()) {
    this.link = link ?? createLink(source)
    const resumable = readResumable()
    this.state = {
      source,
      sheet: 'none',
      scan: null,
      resumable,
      home: null,
      selectedFloor: '1',
      following: true,
      speed: 'slow',
    }
  }

  start(): void {
    this.link.connect()
    this.unlink = this.link.subscribe(() => {
      // Follow the robot's floor unless the crew is looking at another one.
      const robotState = this.link.getState()
      if (robotState && this.state.following && robotState.floor !== this.state.selectedFloor) {
        this.set({ selectedFloor: robotState.floor })
      } else {
        this.emit()
      }
    })
  }

  stopStore(): void {
    this.unlink?.()
    this.link.disconnect()
  }

  /**
   * Swap the data source.
   *
   * Everything about the old one goes with it: a map, a Home point and a scan
   * belong to the robot they came from, and carrying them across would show
   * one source's house while another source's robot drives in it.
   */
  setSource(source: SourceId): void {
    if (source === this.state.source) return
    log('source', { source })
    rememberSource(source)
    this.unlink?.()
    this.link.disconnect()
    this.link = createLink(source)
    localStorage.removeItem(RESUME_KEY)
    this.set({
      source,
      scan: null,
      resumable: null,
      home: null,
      sheet: 'none',
      selectedFloor: '1',
      following: true,
    })
    this.start()
  }

  /** What the running link can do, for screens that must not offer more. */
  capabilities() {
    return (
      this.link.capabilities ?? {
        canDrive: true,
        label: sourceInfo(this.state.source).label,
      }
    )
  }

  getState = (): ScoutState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // --- scan lifecycle ---

  startScan(): void {
    const id = this.link.startScan()
    const scan: ScanRecord = { id, startedAt: Date.now(), floors: ['1'] }
    localStorage.setItem(RESUME_KEY, JSON.stringify(scan))
    setLogScanId(id)
    log('scan.started', { scanId: id })
    this.set({ scan, resumable: null, home: null })
    navigateTo('map')
  }

  resumeScan(): void {
    const scan = this.state.resumable
    if (!scan) return
    setLogScanId(scan.id)
    log('scan.resumed', { scanId: scan.id, startedAt: scan.startedAt })
    this.set({ scan, resumable: null })
    navigateTo('map')
  }

  endScan(): void {
    log('scan.ended', { scanId: this.state.scan?.id })
    this.link.endScan()
    localStorage.removeItem(RESUME_KEY)
    setLogScanId(null)
    // Nothing is kept: map, Home point and the scan record all go.
    this.set({ scan: null, resumable: null, home: null, sheet: 'none' })
    navigateTo('ready')
  }

  // --- navigation ---

  /** Changing screen changes the URL; the router renders what the URL says. */
  go(route: RouteName): void {
    log('screen', { route })
    this.set({ sheet: 'none' })
    navigateTo(route)
  }

  openSheet(sheet: SheetName): void {
    this.set({ sheet })
  }

  closeSheet(): void {
    this.set({ sheet: 'none' })
  }

  // --- floors ---

  selectFloor(floor: FloorId): void {
    const robotFloor = this.link.getState()?.floor
    this.set({ selectedFloor: floor, following: floor === robotFloor })
  }

  setFollowing(following: boolean): void {
    const robotFloor = this.link.getState()?.floor
    this.set({
      following,
      selectedFloor: following && robotFloor ? robotFloor : this.state.selectedFloor,
    })
  }

  /** The crew carried the robot and confirmed where it is: 1 tap. */
  confirmRobotFloor(floor: FloorId): void {
    this.link.setFloor(floor)
    const scan = this.state.scan
    this.set({
      sheet: 'none',
      selectedFloor: floor,
      following: true,
      scan: scan && !scan.floors.includes(floor) ? { ...scan, floors: [...scan.floors, floor] } : scan,
    })
    if (this.state.scan) localStorage.setItem(RESUME_KEY, JSON.stringify(this.state.scan))
  }

  // --- driving ---

  setSpeed(speed: 'slow' | 'fast'): void {
    this.set({ speed })
  }

  drive(forward: number, turn: number): void {
    this.link.drive({ forward, turn, speedLimit: SPEED[this.state.speed] })
  }

  /**
   * The joystick was let go: one zero-speed drive command, so the robot stops
   * now instead of when its watchdog trips. Nothing depends on it arriving:
   * if it is lost, the watchdog still stops the robot. It is a drive command,
   * not STOP, because STOP makes the robot ignore driving for a moment and
   * grabbing the joystick again must work at once.
   */
  releaseDrive(): void {
    this.drive(0, 0)
  }

  stopRobot(): void {
    this.link.stop()
  }

  saveHome(label: string): void {
    const robotState = this.link.getState()
    if (!robotState) return
    const home: HomePoint = {
      floor: robotState.floor,
      x: robotState.pose.x,
      y: robotState.pose.y,
      label,
    }
    log('home.saved', { label, floor: home.floor })
    this.set({ home, sheet: 'none' })
  }

  returnHome(): void {
    const home = this.state.home
    if (!home) return
    this.link.returnHome(home.x, home.y, home.floor)
  }

  // --- derived ---

  /** True once the data on screen is older than the stale threshold. */
  isStale(now = Date.now()): boolean {
    const robotState = this.link.getState()
    if (!robotState) return true
    return now - robotState.lastUpdate > STALE_AFTER_MS
  }

  signalLost(): boolean {
    return this.link.getState()?.signal === 'lost'
  }

  private set(patch: Partial<ScoutState>): void {
    this.state = { ...this.state, ...patch }
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

export const store = new ScoutStore()
