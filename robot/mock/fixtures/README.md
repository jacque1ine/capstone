# SCOUT synthetic map and pose

**These fixtures contain mock data created for SCOUT frontend development.** Fake data was generated for room geometry, body trajectory, visibility change, timestamps, covariance and mock publication rates. No TurtleBot, LiDAR, Gazebo run or external dataset supplied these values.

## How the mock feed is generated

- **Map.** The two map files encode a fictional room cell by cell. In `map.sample.json`, free cells form a doorway in the south wall, an occupied cell marks the interior obstacle, and nine northeast cells are unknown. At 16 seconds the server switches to `map.revealed.json`, where those nine cells have preset floor or wall values. The doorway and obstacle stay in the same places.
- **Pose.** The server starts from `pose.sample.json` at (0.75 m, 0.25 m), facing north. It calculates position and heading from elapsed time: travel 1 m north over 8 seconds, turn 90° clockwise in place over 4 seconds, then travel 2 m east over 12 seconds. It converts each heading to a quaternion and holds the final pose after 24 seconds.
- **Timing and uncertainty.** Each connection starts its replay clock on the first subscription. The server sets message timestamps to one second plus elapsed replay time and publishes the map at 1 Hz and pose at 5 Hz. Every pose copies the same example covariance values from the fixture. [Mock server](../server.py)

## ROS interface and fixture scale

The 8 × 6 grid uses **0.5 m/cell**, so the room spans **4 m × 3 m**. The upstream TurtleBot 4 Jazzy SLAM configuration uses **0.05 m/cell**. The preview reads resolution and origin position from each map. These fixtures have an identity origin orientation. [TurtleBot 4 SLAM configuration](https://github.com/turtlebot/turtlebot4/blob/jazzy/turtlebot4_navigation/config/slam.yaml)

ROS defines the stamped header, map load time, float32 resolution in metres per cell, unsigned cell dimensions, origin pose and signed-byte array. Both stamps have integer sec and nanosec fields. Cell (0,0) starts at the bottom left. Index (x,y) as y × width + x. The fixtures use −1 for unknown, 0 for free and 100 for occupied. [OccupancyGrid](https://github.com/ros2/common_interfaces/blob/jazzy/nav_msgs/msg/OccupancyGrid.msg) · [MapMetaData](https://github.com/ros2/common_interfaces/blob/jazzy/nav_msgs/msg/MapMetaData.msg)

The stamped pose locates the robot body in the same map frame. Position uses metres. Orientation is a unit quaternion. The 36 float64 covariance entries form a row-major 6 × 6 matrix over x, y, z and rotation about those axes. SLAM Toolbox lists map and pose outputs. The deployed names depend on the robot setup. [Geometry message definitions](https://github.com/ros2/common_interfaces/tree/jazzy/geometry_msgs/msg) · [SLAM Toolbox API](https://github.com/SteveMacenski/slam_toolbox/tree/ros2#api)

Each file contains a whole plain-JSON WebSocket frame, shaped like `{"op":"publish","topic":"/map","msg":{...}}`. The development preview uses the browser WebSocket API, unwraps msg once, and converts the ROS payload into FloorMapData or Pose. The planned RosRobotLink currently has no active subscription or automatic unwrapping. [rosbridge protocol](https://github.com/RobotWebTools/rosbridge_suite/blob/ros2/ROSBRIDGE_PROTOCOL.md)


## Detailed room at 0.05 m/cell

The [initial grid](detailed/map.sample.json) and [revealed grid](detailed/map.revealed.json) are additional SCOUT-generated examples. Each covers the same 4 m × 3 m footprint with 80 × 60 cells. We filled rectangles on a 5 cm lattice to represent 10 cm perimeter walls, a 90 cm south doorway, a 40 cm square pillar, a northwest bench, and a cabinet against the east wall. In the initial grid, the northeast 1.5 m × 1.5 m region is marked unknown. The later grid reveals the cabinet and surrounding floor and walls. Each line of the data array holds one row, starting at the south edge.

Use the same pose fixture and trajectory with either pair of maps. Keeping the path fixed lets Jackie compare how two grid resolutions appear at the same physical scale. All surfaces, visibility and poses in both replays are synthetic.
