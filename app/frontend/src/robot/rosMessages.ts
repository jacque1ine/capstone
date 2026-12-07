import { gridBounds } from './occupancy'
import type { FloorId, FloorMapData, OccupancyGrid, Pose } from './types'

/** nav_msgs/msg/OccupancyGrid, as JSON. */
export type RosOccupancyGrid = {
  header: { stamp: { sec: number; nanosec: number }; frame_id: string }
  info: {
    resolution: number
    width: number
    height: number
    origin: {
      position: { x: number; y: number; z: number }
      orientation: { x: number; y: number; z: number; w: number }
    }
  }
  data: number[]
}

/** geometry_msgs/msg/PoseWithCovarianceStamped, as JSON. */
export type RosPoseWithCovariance = {
  header: { stamp: { sec: number; nanosec: number }; frame_id: string }
  pose: {
    pose: {
      position: { x: number; y: number; z: number }
      orientation: { x: number; y: number; z: number; w: number }
    }
    covariance: number[]
  }
}

/** A rosbridge publish frame: {op, topic, msg}. */
export type PublishFrame<T> = { op: 'publish'; topic: string; msg: T }

export function toOccupancyGrid(msg: RosOccupancyGrid): OccupancyGrid {
  return {
    width: msg.info.width,
    height: msg.info.height,
    resolution: msg.info.resolution,
    origin: { x: msg.info.origin.position.x, y: msg.info.origin.position.y },
    data: Int8Array.from(msg.data),
  }
}

export function toFloorMap(msg: RosOccupancyGrid, floor: FloorId): FloorMapData {
  const occupancy = toOccupancyGrid(msg)
  return {
    floor,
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
}

export function toPose(msg: RosPoseWithCovariance): Pose {
  const { position, orientation } = msg.pose.pose
  return { x: position.x, y: position.y, theta: yawOf(orientation) }
}

export function yawOf(q: { x: number; y: number; z: number; w: number }): number {
  const siny = 2 * (q.w * q.z + q.x * q.y)
  const cosy = 1 - 2 * (q.y * q.y + q.z * q.z)
  return Math.atan2(siny, cosy)
}

/** Message time in milliseconds, for working out how old the data is. */
export function stampMs(header: { stamp: { sec: number; nanosec: number } }): number {
  return header.stamp.sec * 1000 + header.stamp.nanosec / 1e6
}
