# SCOUT mapping and driving

Run commands at the repository root. Use Python 3.10+ and Node 24. Only dependency installation needs internet.

```text
iPad SCOUT ── ws :9090/ws ── UGV bridge ── GPIO UART or fake tracks
    │                              │
    │                       localhost /telemetry
    │                              ↓
    └─────── ws :9091/ws ── mapping server ← mock / FLIR HTTP / ROS 2
                                │                 ↑
                         SQLite journal     SLAM Toolbox + TF
```

## Mac simulation

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r robot/mapping/requirements.txt
# With nvm, install and activate the version in .nvmrc
nvm install 24
npm --prefix app/frontend ci
robot/mapping/run.sh
```

Open [SCOUT](http://127.0.0.1:5173/?source=scout), start a scan, select Drive and hold the joystick. The bridge and map use the same track pose. Release to stop. The simulated scanner reveals cells near the robot without collision physics. Ctrl-C stops all children. Keep ports 9090, 9091 and 5173 free. For an automatic tour without controls run `.venv/bin/python -m robot.mapping.server --source mock` alone.

Use an isolated trusted Wi-Fi router with client isolation disabled. WAN can be unplugged. Reserve an address for the host and connect the iPad to that SSID. Use `SCOUT_HOST=0.0.0.0 robot/mapping/run.sh` and open `http://HOST_IP:5173/?source=scout`. These services have no authentication or TLS. Keep them off public networks. Avoid HTTPS pages with insecure WebSockets. Separate hosts can use `?source=scout&robot=ws://PI_IP:9090/ws&mapping=ws://PI_IP:9091/ws` or the existing robot configuration and `VITE_MAPPING_WS`.

## Raspberry Pi 4

Use 64-bit Ubuntu 24.04. Install [ROS 2 Jazzy ros-base and development tools](https://docs.ros.org/en/jazzy/Installation/Ubuntu-Install-Debs.html) for ROS mode. Build the frontend on the Mac with `npm --prefix app/frontend run build` and copy the complete generated `app/frontend/dist` directory to the same path on the Pi, or build there after npm ci.

```sh
sudo apt update
sudo apt install git python3-aiohttp python3-serial
sudo usermod -aG dialout "$USER"
# Log out and back in before accessing the devices.
ls -l /dev/serial0 /dev/serial/by-id/
```

With power disconnected verify the [UGV01 board pinout](https://www.waveshare.com/wiki/UGV01) and [Pi UART levels](https://www.raspberrypi.com/documentation/computers/configuration.html#configure-uarts). Use compatible 3.3 V logic, common ground, GPIO14 TX to board RX and GPIO15 RX to board TX. Enable UART with `enable_uart=1` in /boot/firmware/config.txt, remove the corresponding serial console argument from /boot/firmware/cmdline.txt, disable any serial getty on that UART and reboot. Check the actual device alias. Only the bridge opens this port at 115200 baud.

Secure the chassis with tracks clear. Test feedback before launching the stack.

```sh
UGV_IMU=1 /usr/bin/python3 ugv01/bridge/bridge.py --serial /dev/serial0
# In another shell on the Pi
curl -fsS http://127.0.0.1:9090/telemetry | python3 -m json.tool
```

Check fresh timestamps, L/R in m/s and signs while turning. Compare measured travel and a full rotation. Set UGV_WIDTH in metres (default 0.15) and UGV_TURN_SCALE (default 1). T130 supplies tracks. Optional T126 parsing expects gx/gy/gz and ax/ay/az. Verify firmware keys, axis signs, stationary gravity and known-rate rotation before applying SI scales. Missing readings are null. Track heading remains the default. Stop this diagnostic bridge before running the launcher.

### Existing FLIR mapper

Leave flird running with exclusive LiDAR access. Check `curl http://flirpi.local:8000/api/map/grid`. Run either the complete stack or just the adapter.

```sh
SCOUT_HOST=0.0.0.0 FLIR_URL=http://flirpi.local:8000 robot/mapping/run.sh flir
# Adapter alone
python3 -m robot.mapping.server --source flir --flir-url http://flirpi.local:8000
```

The grid response includes the latest pose, trail and detections. Its polling rate is 1 Hz. A repeated version or age above three seconds marks the data stale.

### ROS 2 mapper

Connect the A2M8 through its USB adapter. Prefer the stable /dev/serial/by-id path. Stop flird before switching. To retain cameras, radar and gas, in the reference flird.py startup loop replace `for worker in extras.values(): worker.start()` with the following and restart that local service. Leave the camera manager unchanged.

```python
for name, worker in extras.items():
    if name not in ("lidar", "mapper"):
        worker.start()
```

Check `sudo fuser /dev/ttyUSB0` before starting the driver. Disable automatic restarts of any competing reader. Configure the app's separate thermal and radar feeds as usual. ROS mode does not project those detections into the SLAM map.

```sh
sudo apt install ros-jazzy-slam-toolbox ros-jazzy-robot-localization python3-colcon-common-extensions
source /opt/ros/jazzy/setup.bash
cd robot/ros2
git clone --depth 1 https://github.com/Slamtec/sllidar_ros2.git src/sllidar_ros2
colcon build
source install/setup.bash
cd ../..
SCOUT_HOST=0.0.0.0 UGV_PORT=/dev/serial0 robot/mapping/run.sh ros2 port:=/dev/ttyUSB0 baud:=115200
```

Open `http://PI_IP:8080/?source=scout` for either Pi stack. The launcher starts the serial bridge, mapping server, static frontend and, for ROS mode, `ros2 launch scout_mapping mapping.launch.py`. To start only the ROS adapter after sourcing the workspace run `/usr/bin/python3 -m robot.mapping.server --source ros2 --host 0.0.0.0`.

Measure sensor poses relative to base_link (+x forward, +y left, +z up). Pass laser_x, laser_y, laser_z, laser_roll, laser_pitch, laser_yaw and equivalent imu_link_* arguments in metres and radians, e.g. `laser_z:=0.18` only for an 18 cm mount. All default to zero. For validated hardware set UGV_IMU=1 and pass calibrated gyro_scale (rad/s per count) and accel_scale (m/s² per count). Both must be nonzero. Add `ekf:=true` only after checking raw data and tuning covariances. EKF takes /tracks and gyro z and becomes the sole odom TF publisher. Initial experimental settings live in robot/ros2/src/scout_mapping/config.

```sh
ros2 topic hz /scan
ros2 topic echo /odom --once
ros2 topic echo /imu/data_raw --once
ros2 topic info /map
ros2 run tf2_ros tf2_echo map base_link
```

Missing /scan suggests a port, baud, power or permission issue. Missing /odom suggests stale track feedback. For lost pose check timestamps, scan frame and TF from map through odom to base_link and its laser and imu_link children. IMU stays silent until calibrated. On a Mac with Docker Desktop, test the Linux build without USB.

```sh
docker build -t scout-jazzy robot/ros2
docker run --rm scout-jazzy bash -c 'source install/setup.bash && ros2 launch scout_mapping mapping.launch.py --show-args'
```

## Sessions and checks

Each JSON frame carries type and Unix timestamp in seconds. Map frames contain a session-relative version, resolution_m, width, height, origin_m, origin_rad and cells_base64 (signed row-major bytes from bottom left, -1 unknown, 0 free, 100 occupied). Pose frames carry x_m, y_m, heading_rad inside pose plus trail_m. Status reports connected, stale and localized. People follow PiMapReading. A reconnect receives the cached frames including the full grid. Live mock and ROS pose updates target 10 Hz, health and maps about 1 Hz.

Start Scan sends `{"action":"start","id":"unique-id"}`. End sends `{"action":"end","id":"unique-id"}`. Sessions are shared by all clients. Starting a recording snapshots the current backend map and does not reset SLAM. End stops recording. Local compressed SQLite history persists until removed. Monitor disk space and protect the files because they include detections. Replay with a fake bridge only, since the frontend's independent control URL remains active.

```sh
sqlite3 .scout/mock.sqlite 'select distinct session from events'
.venv/bin/python -m robot.mapping.server --source mock --replay SESSION_ID
# Automated checks
.venv/bin/python -m unittest robot.mapping.test_pipeline robot.mapping.test_sessions robot.mapping.test_flir robot.mapping.test_ros
.venv/bin/python ugv01/bridge/test_bridge.py
npm --prefix app/frontend test
npm --prefix app/frontend run build
# Optional integration check with Google Chrome installed
npm install --prefix .scout/tools playwright-core
PATH="$PWD/.venv/bin:$PATH" NODE_PATH="$PWD/.scout/tools/node_modules" node robot/mapping/browser.cjs
```

Test mapping interruption in simulation first. The grid should stay visible as stale, STOP should work and restarting the mapper should restore live updates. Disconnect control while holding the joystick and verify zero tracks until release and a fresh command. Use Slow (0.20 m/s) for mapping. Measure physical accuracy within 0.20 m on 9/10 points, speed, latency ≤200 ms, range ≥20 m and stopping within one second of link loss before field use.
