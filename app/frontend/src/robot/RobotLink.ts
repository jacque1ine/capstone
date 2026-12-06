import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'

/**
 * The only way the app talks to the robot.
 *
 * Two implementations: FakeRobotLink (made-up data, no robot needed) and
 * RosRobotLink (rosbridge + roslibjs). Screens never import roslibjs directly,
 * so the whole interface can be built and tested before the robot exists.
 */
export interface RobotLink {
  /**
   * What this link can actually do. A recording and a read-only feed have no
   * robot on the other end: screens disable driving and say why rather than
   * offering a control that does nothing.
   */
  readonly capabilities?: {
    canDrive: boolean
    label: string
    detail?: string
    /**
     * The thermal camera rides on this robot, so its readings can be paired
     * with the robot's position (the heat trail). False for a made-up or
     * recorded robot: the real camera would paint heat on a house it is not in.
     */
    thermalOnRobot?: boolean
  }

  /** Latest robot state, or null before the first message. */
  getState(): RobotState | null
  /** The map of one floor, or null if that floor has not been mapped. */
  getMap(floor: FloorId): FloorMapData | null
  /** Floors the app knows about, lowest first. */
  getFloors(): FloorId[]

  /** Called about 5 times a second or on every message. */
  subscribe(listener: () => void): () => void

  /** Hold-to-drive: about 10 times a second while held, one zero on release. */
  drive(command: DriveCommand): void
  /** Its own command, separate from driving. Must always work. */
  stop(): void
  /** Tell the robot which floor it was set down on. */
  setFloor(floor: FloorId): void
  /** Send the robot back to the saved Home point. */
  returnHome(x: number, y: number, floor: FloorId): void

  /** Start a scan; returns the scan ID. */
  startScan(): string
  /** End a scan: clears the map on the robot and in the app. */
  endScan(): void

  connect(): void
  disconnect(): void
}
