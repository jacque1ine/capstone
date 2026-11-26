# robot/ — the TurtleBot4 side

Everything that runs **on the robot or on the laptop talking to it**: ROS 2
Jazzy bringup, SLAM, the rosbridge server the iPad connects to, and the FLIR
ONE Pro integration.

Annie owns this folder.

It is deliberately separate from `app/`. The app is a browser talking to
rosbridge over a websocket; this is ROS 2 nodes, launch files and robot
config. They meet at exactly one place — the topic names — and nowhere else,
which is what lets the two be worked on at the same time without collisions.

## The contract between here and the app

The app talks to the robot **only** through `rosbridge_suite`, and only with
the topics listed in `app/frontend/src/robot/RosRobotLink.ts`. Those names are
written down there as *guesses*, with `confirmed: false`, because the hard
rule is to check them on the robot rather than assume them:

```bash
ros2 topic list -t
ros2 topic info /map --verbose
```

When a name is confirmed, change it in that file and set `confirmed: true`.
If a topic here is renamed, that file is the one place the app needs updating.

Two safety rules live on this side, not in the browser:

- **The watchdog.** The app sends drive commands at about 10 Hz while the
  joystick is held and *nothing at all* when it is released. The robot must
  stop when commands stop arriving (within 1 s, `docs/specs.md` §5). A browser
  cannot be trusted to send a stop: the tab can die, the link can drop, the
  iPad can sleep mid-drive.
- **The speed cap.** Slow 0.20 m/s, Fast 0.31 m/s, and 0.31 m/s is the hard
  safe-mode maximum. The app will not command more; the robot should not
  accept more either.

## Layout

```
robot/
  launch/   ROS 2 launch files (bringup, SLAM, rosbridge)
  config/   params: SLAM, nav, speed limits
  docs/     notes on the robot setup, and the FLIR integration as it is worked out
```

## Open

How FLIR ONE Pro frames reach ROS 2 is the biggest technical unknown in the
project (`docs/dev-plan.md` Phase 0): the camera is built to plug into a
phone. Until it is solved the app draws an obviously disconnected camera view
rather than a plausible-looking fake.
