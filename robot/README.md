# SCOUT robot tools

Annie maintains this folder for SCOUT’s TurtleBot 4 integration. The working component today is a Python server that replays a synthetic room map and robot pose over WebSocket. Jackie can use it to exercise the iPad app’s map renderer on a laptop with no ROS installation or robot hardware.

## What’s in this folder

| Path | Contents |
| --- | --- |
| [mock/server.py](mock/server.py) | Python server that reads the fixtures and starts a separate replay for each WebSocket client. |
| [mock/requirements.txt](mock/requirements.txt) | Python dependency for the server, `aiohttp`. |
| [mock/fixtures/](mock/fixtures/) | Original map and pose examples plus a higher-resolution pair of synthetic maps. The [fixture README](mock/fixtures/README.md) explains how the mock data was created, its scale, and the ROS message fields. |
| [mock/feed.test.js](mock/feed.test.js) | JavaScript client that connects to a running server and checks the full 24-second replay. The adjacent npm manifest and lockfile supply its test dependency. |
| [launch/](launch/) | Placeholder for ROS 2 launch files for robot bringup, SLAM, and rosbridge. |
| [config/](config/) | Placeholder for robot parameters such as mapping resolution and speed limits. |
| [docs/](docs/) | Placeholder for hardware setup and integration notes. |

## What data is sent

On a TurtleBot 4 running SLAM Toolbox, the mapping software processes laser scans and publishes an occupancy grid and the estimated robot pose. The Python mock stands in for that publisher. The backend handoff is the WebSocket feed and the three example messages. Jackie decides how the iPad app displays them. [SLAM Toolbox published topics](https://github.com/SteveMacenski/slam_toolbox/tree/ros2#api)

- **Map.** Each message contains the whole grid, including its width, height, origin, metres per cell, and row-major cell values. In the fixtures, −1 means unknown, 0 means free, and 100 means occupied. These 8 × 6 examples use **0.5 m/cell** to describe a 4 m × 3 m room. The upstream TurtleBot 4 Jazzy configuration uses **0.05 m/cell**, so consumers should read `msg.info.resolution` on every map. [TurtleBot 4 mapping configuration](https://github.com/turtlebot/turtlebot4/blob/jazzy/turtlebot4_navigation/config/slam.yaml)
- **Pose.** Each message locates the robot body in the same map frame as the grid. It provides position in metres, orientation as a quaternion, and a 36-element covariance array. The frontend can use position and heading to place a marker.

The message fields follow the ROS interfaces. SCOUT supplied the room, trajectory, reveal, timing, and covariance for this repeatable example. [Fixture provenance and message definitions](mock/fixtures/README.md)

## Run the synthetic feed

From the repository root, create the Python environment and install the dependency once.

```sh
cd robot/mock
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

From that directory, start the feed for devices on the same Wi-Fi.

```sh
.venv/bin/python server.py --host 0.0.0.0
```

Add `--detailed` to replay the 80 × 60 room at 0.05 m/cell, with thinner walls and additional furniture. The default replays the original 8 × 6 examples. Both use the same topics and pose trajectory.

For a Mac-only session, omit `--host` to use the default loopback address. Clients connect to `ws://<Mac-host>:9090/ws`. The server also accepts `--port` or the environment variables `HOST` and `PORT`.

| Topic | ROS 2 message type | Mock rate |
| --- | --- | --- |
| `/map` | `nav_msgs/msg/OccupancyGrid` | 1 Hz |
| `/pose` | `geometry_msgs/msg/PoseWithCovarianceStamped` | 5 Hz |

A client sends `{"op":"subscribe","topic":"/map"}` and `{"op":"subscribe","topic":"/pose"}` on one socket. Each subscription receives the current value immediately. The ROS payload is in the publish frame’s `msg` field.

## What the local web preview shows

The `?synthetic` page is an optional integration check inside the local development build of Jackie’s app. Vite serves the page on port 5173. The browser opens a WebSocket to the Python server on port 9090, subscribes to both topics, and passes the received grid and pose to Jackie’s existing `FloorMap` component. The fixture supplies the walls and doorway, the server supplies the changing pose, and `FloorMap` paints the cells and draws the marker. [Preview code](../app/frontend/src/dev/SyntheticPreview.tsx) · [FloorMap renderer](../app/frontend/src/components/FloorMap.tsx)

The public GitHub Pages build uses the app’s built-in fake robot. The local preview lets Jackie test the backend feed independently of that deployed demo. [Frontend entry point](../app/frontend/src/main.tsx)

### Open the preview

In a second terminal, start the frontend from the repository root using Node 24.15 or later.

```sh
cd app/frontend
npm ci
npm run dev
```

Open `http://localhost:5173/?synthetic` on the Mac, or `http://<Mac-LAN-address>:5173/?synthetic` on an iPad on the same Wi-Fi. The preview uses the page’s hostname for the feed. Set `VITE_SYNTHETIC_WS` when starting the frontend to supply a different WebSocket URL. For a custom pose topic, set `POSE_TOPIC` on the server and `VITE_SYNTHETIC_POSE_TOPIC` on the frontend.

The robot enters through the south doorway, travels north, turns right in place from 8 to 12 seconds, then travels east until 24 seconds. At 16 seconds the northeast cells become visible. Reload the page to start a fresh replay.

## Test the feed

With the Python server running in its default 8 × 6 mode, run the client test from the repository root.

```sh
cd robot/mock
npm ci
npm test
```

The test checks both subscriptions, map dimensions and cells, pose orientation and covariance, travel through free cells, the stationary turn, and the northeast reveal. Set `FEED_URL` if the server uses a different address.

## Physical robot integration

On the RoboHub robot, confirm the ROS distribution, deployed topic names and namespaces, pose availability, message types, frame IDs, resolution, and observed rates. Capture one map and one pose from the deployed bridge to compare its wire format with the fixtures. Use `ros2 topic list -t` and `ros2 topic info /map --verbose` during bringup, then record confirmed topics in the frontend’s [RosRobotLink](../app/frontend/src/robot/RosRobotLink.ts). The planned robot-side drive watchdog and speed cap are described in the [engineering specifications](../docs/specs.md).
