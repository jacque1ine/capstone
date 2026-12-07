import type { RobotLink } from './RobotLink'
import type { DriveCommand, FloorId, FloorMapData, RobotState } from './types'
import { log } from '../lib/log'

// TurtleBot 4 candidates. Confirm names and types with `ros2 topic list -t` on the robot.
type TopicGuess = { topic: string; type: string; confirmed: boolean }

export const TOPICS: Record<string, TopicGuess> = {
  map: { topic: '/map', type: 'nav_msgs/msg/OccupancyGrid', confirmed: false },
  pose: { topic: '/amcl_pose', type: 'geometry_msgs/msg/PoseWithCovarianceStamped', confirmed: false },
  odom: { topic: '/odom', type: 'nav_msgs/msg/Odometry', confirmed: false },
  battery: { topic: '/battery_state', type: 'sensor_msgs/msg/BatteryState', confirmed: false },
  cmdVel: { topic: '/cmd_vel', type: 'geometry_msgs/msg/Twist', confirmed: false },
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
