/** Everything the app knows about the robot. Units: metres, radians, seconds. */

export type FloorId = 'B' | '1' | '2' | '3'

export type Pose = {
  /** metres, map frame */
  x: number
  y: number
  /** radians, 0 = +x, counter-clockwise */
  theta: number
}

export type Segment = { x1: number; y1: number; x2: number; y2: number }

export type Rect = { x: number; y: number; w: number; h: number }

export type HeatPoint = {
  x: number
  y: number
  /** °C */
  temp: number
}

/**
 * One floor's map. The real link turns a ROS OccupancyGrid (0.05 m/cell,
 * specs.md §2) into this shape; the fake link makes it up.
 */
export type FloorMapData = {
  floor: FloorId
  /** Bounds of the mapped area, metres. */
  bounds: Rect
  /** Floor area the robot has seen (white). */
  explored: Rect[]
  /** Walls the LiDAR has seen. */
  walls: Segment[]
  /** Walls SLAM is guessing (drawn dashed). */
  guessedWalls: Segment[]
  /** Areas not visited yet (hatched). */
  unexplored: Rect[]
  stairs: Rect[]
  /** Where the robot has driven. */
  breadcrumbs: { x: number; y: number }[]
  /** Thermal readings projected onto the floor. */
  heat: HeatPoint[]
  coverage: 'none' | 'partial' | 'mapped'
}

export type HomePoint = {
  floor: FloorId
  x: number
  y: number
  /** "Front door", "Back door", "Side door", "Garage" */
  label: string
}

export type RobotState = {
  pose: Pose
  floor: FloorId
  /** 0..100 */
  robotBattery: number
  /** 0..100, the FLIR ONE Pro's own battery: it may run out first (specs.md §7). */
  thermalBattery: number
  signal: 'strong' | 'ok' | 'weak' | 'lost'
  mapping: boolean
  /** Hottest reading in the camera's view, °C. */
  hottestTemp: number
  /** Timestamp (ms) of the last message from the robot. */
  lastUpdate: number
  /** The robot says it was picked up, if that signal exists. */
  lifted: boolean
}

export type DriveCommand = {
  /** -1..1, forward positive */
  forward: number
  /** -1..1, left positive */
  turn: number
  /** m/s cap: Slow 0.20, Fast 0.31 (specs.md §6) */
  speedLimit: number
}

export const SPEED = { slow: 0.2, fast: 0.31 } as const

/** Data older than this is labelled stale (specs.md §5). */
export const STALE_AFTER_MS = 2000
/** The robot must be commanded to stop within this of losing the link (specs.md §5). */
export const SIGNAL_LOSS_STOP_MS = 1000
/** Drive commands go out at about this rate while the joystick is held. */
export const DRIVE_HZ = 10
