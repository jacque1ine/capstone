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
| `scripts/drive.py` | Through the bridge: drives for a set time (default 0.2 m/s for 2 s), then stops. |
| `scripts/stop_time.py` | Through the bridge: times how long the robot takes to stop and how far it rolls, against the 1 s spec. |
| `scripts/turn_check.py` | Through the bridge: spins left and right and checks the heading's direction and, with a hand measurement, its accuracy. |

Put the robot on a block so the tracks are off the ground for first runs.

## Bridge: connect the iPad app to the UGV01

`bridge/bridge.py` sits between the app and the robot:

```
iPad app  <-- WebSocket -->  bridge (laptop now, Pi later)  <-- JSON -->  UGV01
```

It speaks the same rosbridge-style messages as Annie's mock server and the
TurtleBot's rosbridge, so a ROS link in the app can drive either robot.

| Topic | Direction | Type |
|---|---|---|
| `/pose` | bridge to app, 10 Hz | `geometry_msgs/msg/PoseWithCovarianceStamped` |
| `/odom` | bridge to app, 10 Hz | `nav_msgs/msg/Odometry` |
| `/battery_state` | bridge to app, 1 Hz | `sensor_msgs/msg/BatteryState` |
| `/cmd_vel` | app to bridge | `geometry_msgs/msg/Twist` |
| `/scout/stop` | app to bridge | `std_msgs/msg/Empty` |

Safety, enforced in the bridge (the UGV01 firmware is not known to do it):
stops the robot if no `/cmd_vel` arrives for 0.3 s (so it stops about 0.3 s
after the joystick is released), caps speed at 1.0 m/s,
treats STOP as its own command, and stops when the last app disconnects or the
bridge exits.

```sh
python3 -m venv ugv01/.venv
ugv01/.venv/bin/pip install -r ugv01/requirements.txt
ugv01/.venv/bin/python ugv01/bridge/test_bridge.py                 # checks, no robot needed
ugv01/.venv/bin/python ugv01/bridge/bridge.py --fake --host 0.0.0.0  # simulated robot
ugv01/.venv/bin/python ugv01/bridge/bridge.py --host 0.0.0.0         # real robot over Wi-Fi
```

Clients connect to `ws://<laptop-ip>:9090/ws`. Don't run Annie's mock server at
the same time: both use port 9090 (or pass `--port`).

### Drive the robot from the iPad app

1. Start the bridge: `ugv01/.venv/bin/python ugv01/bridge/bridge.py --host 0.0.0.0`
2. Start the app: `cd app/frontend && npm run dev -- --host`
3. On the Mac or iPad, open the app's Network URL with the bridge address added:
   `http://<mac-ip>:5173/?robot=ws://<mac-ip>:9090/ws`

Without `?robot=...` the app uses its fake robot as before. This only works from
the dev server: the GitHub Pages build is HTTPS, and browsers block it from
opening a plain `ws://` connection.

Track width (`TRACK_WIDTH` in `bridge.py`) is 0.15 m, measured centre to centre.
Before relying on it, check the turning direction (`YAW_SIGN`) at the top of `bridge.py`.

Heading comes from the tracks by default (`HEADING_SOURCE = "tracks"`): the bridge adds up
turning from the speed difference between the two tracks. The IMU yaw was snapping back to the
starting direction after turns, so it is kept only as an option (`"imu"`). Every 2 s the bridge
prints both headings so they can be compared. Tracks slip when turning, so `TURN_SCALE`
corrects it: real turn / reported turn. It is 0.80, from `scripts/turn_check.py` on
2026-12-07, where the tracks over-read turns by about 25%. Re-run that script to check it.

## Tests through the bridge

`drive.py`, `stop_time.py` and `turn_check.py` in `scripts/` drive the robot
through the bridge, the same way the app does. Start the bridge first, then run
them from the repo root with the UGV01 environment (`ugv01/.venv/bin/python
ugv01/scripts/<script>.py --help`). Add `--url ws://<ip>:9090/ws` if the bridge
is on another machine. Each one stops the robot when it ends or on Ctrl-C, and
the bridge stops it if the script dies. Give it clear floor anyway.

**`stop_time.py`** drives until the tracks report the speed, then cuts the
commands and times how long until `/odom` shows them at zero (accurate to about
0.1 s, as `/odom` comes 10 times a second):

| `--mode` | What it does | What it tests |
|---|---|---|
| `lost` (default) | Stops sending commands | The watchdog: the iPad or Wi-Fi dies mid-drive |
| `release` | Sends one zero-speed command | Letting go of the joystick |
| `stop` | Sends STOP | The STOP button |

**`turn_check.py`** spins left, then right, until the bridge's heading has
changed by `--angle` (default 90°). A left turn must increase the heading.
To check the amount too, put tape on the floor along the robot's side before
each turn, measure the real turn afterwards (protractor or phone compass) and
type it in; the script prints the error. A steady error means `TURN_SCALE` in
`bridge.py` needs adjusting. `--no-ask` checks the direction only.

Both take `--runs` and `--csv ugv01/logs/<name>.csv` (`logs/` is not
committed). With `bridge.py --fake` they only show the script works: the
simulated robot is perfect.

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
- **Integration.** A `UgvRobotLink.ts` beside `FakeRobotLink` and
  `RosRobotLink` in `app/frontend/src/robot/`, via a pull request reviewed by
  Jackie.

## Feedback the firmware reports (checked 2026-11-30)

`{"T":130}` returns `{"T":1001, "L", "R", "r", "p", "y", "temp", "v"}`:
track speeds (m/s), roll, pitch, yaw (degrees), temperature, battery volts.
`{"T":126}` returns `{"T":1002, ...}` with roll, pitch, yaw plus raw
accelerometer (`ax ay az`), gyro (`gx gy gz`) and magnetometer (`mx my mz`).

## Open questions

- Whether `L`/`R` are measured track speeds or echo the command (check while driving).
- Which direction is positive yaw, and how much yaw drifts with the motors running.
- Whether the firmware already has a command-timeout stop.
