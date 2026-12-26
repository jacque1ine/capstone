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
  /** 'located' (default): the heat is at x, y. 'seen': seen from x, y towards `bearing`. */
  kind?: 'located' | 'seen'
  /** For 'seen': which way the heat was, radians in the map frame. */
  bearing?: number
}

/**
 * A ROS 2 nav_msgs/msg/OccupancyGrid, as the app needs it.
 *
 * This is what SLAM actually publishes: not walls and rooms, but a flat grid
 * of cells, one byte each.
 *
 *   -1       unknown — never seen by the LiDAR
 *   0..100   probability the cell is occupied, as a percentage
 *
 * The array is row-major starting at the **bottom-left** corner, which is the
 * opposite of a canvas, so drawing it means flipping rows.
 *
 * `origin` is where cell (0,0) sits in the map frame, in metres. A cell's
 * centre in world coordinates is
 *   x = origin.x + (col + 0.5) * resolution
 *   y = origin.y + (row + 0.5) * resolution
 */
export type OccupancyGrid = {
  /** cells across */
  width: number
  /** cells up */
  height: number
  /** metres per cell. specs.md 2 asks for 0.05. */
  resolution: number
  /** World position of the grid's bottom-left corner, metres. */
  origin: { x: number; y: number }
  /** width * height bytes, row-major from the bottom-left. */
  data: Int8Array
}

/**
 * One floor's map.
 *
 * `occupancy` is the real thing from SLAM, and what the app draws when it is
 * there. The vector fields beside it describe the same floor in shapes, which
 * is how the fake map was built before there was a grid, and how the legend's
 * symbols (stairs, breadcrumbs, heat) are still carried: a grid has no idea
 * what a staircase is.
 */
export type FloorMapData = {
  floor: FloorId
  /** What SLAM published, if the link has given us one. */
  occupancy?: OccupancyGrid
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
  /** People found by the camera and radar, where the link places them. */
  people?: PersonMark[]
  coverage: 'none' | 'partial' | 'mapped'
}

/**
 * Somebody the robot's sensors found, placed on the map.
 *
 * The thermal camera gives the direction, the LiDAR the distance in that
 * direction, and the radar confirms it and adds breathing when the robot is
 * still. A mark stays where the person was last seen and says how long ago.
 */
export type PersonMark = {
  id: number
  x: number
  y: number
  seenBy: ('camera' | 'radar')[]
  /** False when only the radar saw them: the distance is known, the direction is not. */
  located: boolean
  /** Seen within the last few seconds. */
  inView: boolean
  /** Seconds since they were last seen. */
  seenAgo: number
  /** Breaths a minute from the radar, or null where it has no reliable reading. */
  breathing: number | null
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
  /**
   * 0..100, or null where the link does not report it.
   *
   * null is not 0: a feed that carries no battery topic must not render as a
   * flat battery. The status cluster shows a dash for it.
   */
  robotBattery: number | null
  /** 0..100 or null, the FLIR ONE Pro's own battery: it may run out first (specs.md §7). */
  thermalBattery: number | null
  signal: 'strong' | 'ok' | 'weak' | 'lost'
  mapping: boolean
  mapStatus?: "Live" | "Stale" | "Pose lost" | "Ended"
  /** Hottest reading in the camera's view, °C, or null where there is no camera. */
  hottestTemp: number | null
  /** Timestamp (ms) of the last message from the robot. */
  lastUpdate: number
  /** The robot says it was picked up, if that signal exists. */
  lifted: boolean
  /** The message's own timestamp, where the link reports one. */
  stamp?: number
}

export type DriveCommand = {
  /** -1..1, forward positive */
  forward: number
  /** -1..1, left positive */
  turn: number
  /** m/s cap: Slow 0.20, Fast 1.00 (specs.md §6, raised 2026-11-30) */
  speedLimit: number
}

export { SPEED_LIMITS as SPEED, STALE_AFTER_MS, SIGNAL_LOSS_STOP_MS, DRIVE_HZ } from '../config/specs'
