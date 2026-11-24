import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import { log } from '../lib/log'

/**
 * The real link: rosbridge_suite on the robot, roslibjs here (dev-plan Phase 3).
 *
 * NOT WIRED UP YET, ON PURPOSE.
 *
 * CLAUDE.md hard rule: confirm the exact topic names and message types on the
 * robot before using them, never guess. The names below are what a stock
 * TurtleBot4 on ROS 2 Jazzy usually publishes, written down as a question to
 * answer on the robot, not as fact. Run this on the robot and fill them in:
 *
 *   ros2 topic list -t
 *   ros2 topic info /map --verbose
 *
 * Phase 4 adds control, and STOP is built and tested before anything else can
 * move the robot. The watchdog that stops the robot when commands stop
 * arriving lives on the robot side, not here: a stalled browser must not be
 * able to leave the robot driving.
 */

type TopicGuess = { topic: string; type: string; confirmed: boolean }

export const TOPICS: Record<string, TopicGuess> = {
  map: { topic: '/map', type: 'nav_msgs/msg/OccupancyGrid', confirmed: false },
  pose: { topic: '/amcl_pose', type: 'geometry_msgs/msg/PoseWithCovarianceStamped', confirmed: false },
  odom: { topic: '/odom', type: 'nav_msgs/msg/Odometry', confirmed: false },
  battery: { topic: '/battery_state', type: 'sensor_msgs/msg/BatteryState', confirmed: false },
  cmdVel: { topic: '/cmd_vel', type: 'geometry_msgs/msg/Twist', confirmed: false },
  // The FLIR ONE Pro is built to plug into a phone: how its frames reach ROS 2
  // is the biggest open question (dev-plan Phase 0).
  thermal: { topic: '/thermal/image_raw', type: 'sensor_msgs/msg/Image', confirmed: false },
}

export class RosRobotLink implements RobotLink {
  constructor(private readonly url: string) {}

  connect(): void {
    log('ros.connect', { url: this.url })
    throw new Error(
      'RosRobotLink is not implemented yet. Confirm the topic names on the robot first (see TOPICS in this file), then build it in Phase 3.',
    )
  }

  disconnect(): void {}
  getState(): RobotState | null {
    return null
  }
  getMap(_floor: FloorId): FloorMapData | null {
    return null
  }
  getFloors(): FloorId[] {
    return []
  }
  subscribe(_listener: () => void): () => void {
    return () => {}
  }
  drive(_command: DriveCommand): void {}
  stop(): void {}
  setFloor(_floor: FloorId): void {}
  returnHome(_x: number, _y: number, _floor: FloorId): void {}
  startScan(): string {
    return ''
  }
  endScan(): void {}
}
