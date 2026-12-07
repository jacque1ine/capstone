# Working in this repo

Two halves, one repo. The halves meet at the topic names and
nowhere else.

| Folder | What it is | Who |
|---|---|---|
| `app/frontend` | The iPad app: React + TypeScript + Vite PWA | app side |
| `app/backend` | Log collector for test runs (not the robot) | app side |
| `robot/` | TurtleBot4: ROS 2 Jazzy, SLAM, rosbridge, FLIR | robot side |
| `docs/` | Design brief, specs, decisions log, dev plan | Both |

`.github/CODEOWNERS` reflects this, so a pull request touching the other
side's folder asks them for a review automatically — once the handles are
filled in there (they are left blank on purpose: a guessed username would
request a review from a stranger).

## Day to day

```bash
# the app
cd app/frontend && npm install && npm run dev -- --host

# the log collector, on the test laptop
cd app/backend && npm start

# the robot
cd robot        # see robot/README.md
```

## Branches and commits

- Branch off `main`, named `<you>/<what>`: `robot/rosbridge-bringup`, `app/drive-screen`.
- Small commits with a real message. The subject says what changed; the body
  says why, if why is not obvious.
- Open a pull request against `main`. GitHub Actions runs the frontend tests,
  typecheck and production build before review. Fix failing checks before merging.
- Anything touching STOP, the speed caps or the watchdog gets a second pair of
  eyes, whichever folder it lands in.

## The one rule that crosses the line between the halves

The app sends drive commands at about 10 Hz while the joystick is held, then
one zero-speed command on release so the robot stops at once, and nothing
after that. The robot must **never depend** on that zero arriving: it stops by
itself when commands stop arriving. Neither side may remove the robot's
watchdog because the app now sends a stop on release: a tab that dies, a link
that drops or an iPad that sleeps sends nothing, and would leave the robot
driving. The release command is a zero `/cmd_vel`, not STOP, because STOP
makes the robot ignore driving for a moment. See `robot/README.md`.

## Changing a design value

Colours, type sizes, touch targets and radii live in
`docs/design/tokens.json`, and the app's Tailwind theme is generated from it.
Change the token, not the component.
