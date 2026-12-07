# SCOUT on the Waveshare UGV01

This folder brings up SCOUT on the Waveshare UGV01 tracked
chassis, alongside the TurtleBot 4 work in `robot/`. Nothing here changes the app
or the TurtleBot code.

## How the UGV01 is controlled

The UGV01's driver board runs an ESP32 that takes JSON commands. There is no ROS
on the robot. Commands can reach it two ways:

| From                       | Link                       | Address                                        |
| -------------------------- | -------------------------- | ---------------------------------------------- |
| A laptop (no Pi needed)    | Wi-Fi, HTTP                | `http://<robot-ip>/js?json=<command>`          |
| The Raspberry Pi (planned) | GPIO serial at 115200 baud | `/dev/ttyAMA0` (Pi 5) or `/dev/serial0` (Pi 4) |

The robot's own hotspot is `UGV` (password `12345678`) at `192.168.4.1`.
On another network, the scripts use the IP in the `UGV01_IP` environment variable
(`export UGV01_IP=192.168.2.x` in `~/.zshrc`), or one passed on the command line.

Commands used so far:

| Command                           | What it does                           |
| --------------------------------- | -------------------------------------- |
| `{"T":1,"L":0.2,"R":0.2}`         | Set left and right track speeds in m/s |
| `{"T":130}`                       | Base feedback (speeds, voltage, ...)   |
| `{"T":126}`                       | IMU data, including heading            |
| `{"T":3,"lineNum":0,"Text":"hi"}` | Write a line on the OLED               |

Full command list: Waveshare's `ugv_rpi` repo, notebook
`tutorial_en/08 Microcontroller JSON Command Set.ipynb`, and the
[UGV01 wiki](https://www.waveshare.com/wiki/UGV01).

## Scripts

| Script                      | What it does                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `scripts/wifi_test.py`      | From a laptop: prints feedback and IMU data, drives forward 1 s, stops. Standard library only. |
| `scripts/set_wifi.py`       | Makes the robot join another Wi-Fi network (2.4 GHz only) and keep its `UGV` hotspot.          |
| `scripts/path_plot.py` | Drive with the arrow keys and watch the dead-reckoned path drawn live. Saves a CSV to `logs/`. Needs `matplotlib`. |
| `scripts/pi_serial_test.py` | Same test as `wifi_test.py`, over the Pi's serial port. Needs `pyserial`.                      |

Put the robot on a block so the tracks are off the ground for first runs.

## Bridge: connect the iPad app to the UGV01

`bridge/bridge.py` sits between the app and the robot:

```
iPad app  <-- WebSocket -->  bridge (laptop now, Pi later)  <-- JSON -->  UGV01
```

The bridge uses the same WebSocket publish and subscribe envelopes as the
fixture server. The app sends UGV01 commands through its bridge adapter.

| Topic | Direction | Type |
|---|---|---|
| `/pose` | bridge to app, 10 Hz | `geometry_msgs/msg/PoseWithCovarianceStamped` |
| `/odom` | bridge to app, 10 Hz | `nav_msgs/msg/Odometry` |
| `/battery_state` | bridge to app, 1 Hz | `sensor_msgs/msg/BatteryState` |
| `/cmd_vel` | app to bridge | `geometry_msgs/msg/Twist` |
| `/scout/stop` | app to bridge | `std_msgs/msg/Empty` |

Safety, enforced in the bridge (the UGV01 firmware is not known to do it):
stops the robot if no `/cmd_vel` arrives for 0.3 s, caps speed at 1.0 m/s,
treats STOP as its own command, and stops when the last app disconnects or the
bridge exits. Joystick release sends one zero-speed command for an immediate
stop. The watchdog covers a dropped release or a closed app.

```sh
python3 -m venv ugv01/.venv
ugv01/.venv/bin/pip install -r ugv01/requirements.txt
ugv01/.venv/bin/python ugv01/bridge/test_bridge.py                 # checks, no robot needed
ugv01/.venv/bin/python ugv01/bridge/bridge.py --fake --host 0.0.0.0  # simulated robot
ugv01/.venv/bin/python ugv01/bridge/bridge.py --host 0.0.0.0         # real robot over Wi-Fi
```

Clients connect to `ws://<laptop-ip>:9090/ws`. Avoid running the fixture server at
the same time: both use port 9090 (or pass `--port`).

### Drive the robot from the iPad app

1. Start the bridge: `ugv01/.venv/bin/python ugv01/bridge/bridge.py --host 0.0.0.0`
2. Start the app: `cd app/frontend && npm run dev -- --host`
3. On the Mac or iPad, open the app's Network URL with the bridge address added:
   `http://<mac-ip>:5173/?robot=ws://<mac-ip>:9090/ws`

The Ready screen also offers the UGV01 as a data source. Use the local
dev server for a plain WebSocket connection: the GitHub Pages build is HTTPS, and browsers block it from
opening a plain `ws://` connection.

Track width (`TRACK_WIDTH` in `bridge.py`) is 0.15 m, measured centre to centre.
Before relying on it, check the turning direction (`YAW_SIGN`) at the top of `bridge.py`.

Heading comes from the tracks by default (`HEADING_SOURCE = "tracks"`): the bridge adds up
turning from the speed difference between the two tracks. The IMU yaw was snapping back to the
starting direction after turns, so it is kept only as an option (`"imu"`). Every 2 s the bridge
prints both headings so they can be compared. Tracks slip when turning, so calibrate
`TURN_SCALE`: spin the robot exactly one full turn, read the "tracks" number, and set
`TURN_SCALE = 360 / that number`.

## Batteries

Three flat-top, **unprotected** 18650 cells in series (Waveshare's requirement),
from a reputable brand such as Samsung 30Q, LG HG2, Molicel P28A or Panasonic
NCR18650GA. Charge with the included 12.6 V supply. If the LED lights when the
cells are inserted, they are in backwards: do not charge.

## Before connecting to the app

- **Watchdog.** The app sends drive commands about 10 times a second while the
  joystick is held, then one zero-speed `/cmd_vel` on release (see
  `CONTRIBUTING.md`). The bridge must not rely on that zero: it stops the
  UGV01 0.3 s after commands stop arriving (`WATCHDOG_S` in
  `bridge/bridge.py`), well inside the team's 1 s rule.
- **Map.** The app's map screen reads a ROS-style occupancy grid. The UGV01 has
  no SLAM, so the Pi will build that grid from the ultrasonic sensor and
  odometry.
- **Integration.** The app receives poses and battery readings and sends
  drive commands through [BridgeRobotLink](../app/frontend/src/robot/BridgeRobotLink.ts).

## Feedback the firmware reports (checked 2026-11-30)

`{"T":130}` returns `{"T":1001, "L", "R", "r", "p", "y", "temp", "v"}`:
track speeds (m/s), roll, pitch, yaw (degrees), temperature, battery volts.
`{"T":126}` returns `{"T":1002, ...}` with roll, pitch, yaw plus raw
accelerometer (`ax ay az`), gyro (`gx gy gz`) and magnetometer (`mx my mz`).

## Open questions

- Whether `L`/`R` are measured track speeds or echo the command (check while driving).
- Which direction is positive yaw, and how much yaw drifts with the motors running.
- Whether the firmware already has a command-timeout stop.
