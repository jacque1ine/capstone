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

## Batteries

Three flat-top, **unprotected** 18650 cells in series (Waveshare's requirement),
from a reputable brand such as Samsung 30Q, LG HG2, Molicel P28A or Panasonic
NCR18650GA. Charge with the included 12.6 V supply. If the LED lights when the
cells are inserted, they are in backwards: do not charge.

## Before connecting to the app

- **Watchdog.** The app sends drive commands about 10 times a second while the
  joystick is held and nothing on release (see `CONTRIBUTING.md`). Confirm the
  UGV01 stops on its own within 1 s when commands stop arriving, or add that on
  the Pi.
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
