import type { OccupancyGrid, Pose } from './types'

/**
 * The ROS 2 messages as they arrive over the websocket, and how they become
 * the app's own types.
 *
 * This is the whole surface between the robot side and the app: an
 * OccupancyGrid and a PoseWithCovarianceStamped, both wrapped in a rosbridge
 * publish frame. Everything downstream works in metres and radians and knows
 * nothing about ROS.
 */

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
    // Read from the message every time: the fixtures are 0.5 m/cell and the
    // TurtleBot's SLAM is 0.05, and a hard-coded value would be wrong on one
    // of them. The origin moves too, as SLAM grows the grid.
    resolution: msg.info.resolution,
    origin: { x: msg.info.origin.position.x, y: msg.info.origin.position.y },
    data: Int8Array.from(msg.data),
  }
}

export function toPose(msg: RosPoseWithCovariance): Pose {
  const { position, orientation } = msg.pose.pose
  return { x: position.x, y: position.y, theta: yawOf(orientation) }
}

/**
 * Yaw out of a quaternion.
 *
 * The robot drives on a floor, so only rotation about z matters, and the full
 * conversion collapses to this. Written out rather than pulled from a library
 * because it is four lines and the assumption behind it is worth stating.
 */
export function yawOf(q: { x: number; y: number; z: number; w: number }): number {
  const siny = 2 * (q.w * q.z + q.x * q.y)
  const cosy = 1 - 2 * (q.y * q.y + q.z * q.z)
  return Math.atan2(siny, cosy)
}

/** Message time in milliseconds, for working out how old the data is. */
export function stampMs(header: { stamp: { sec: number; nanosec: number } }): number {
  return header.stamp.sec * 1000 + header.stamp.nanosec / 1e6
}
