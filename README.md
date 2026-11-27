# SCOUT

A landscape iPad web app (PWA) that controls one TurtleBot4 for Waterloo Fire
Rescue. The robot maps a house one floor at a time; the app shows the live map,
lets a firefighter drive it, save a Home point, send it Home, and STOP it at any
moment. SYDE 461/462 capstone prototype.

The app currently runs entirely on **fake data**: there is no robot link yet.
Every screen and every state works, so the interface can be tested with
firefighters before the robot is wired up (dev-plan Phase 2).

**Live:** https://jacque1ine.github.io/capstone/ — deployed from `main` by
GitHub Actions on every push. The repository is private; the published site is
public, which is how Pages works outside an Enterprise plan. It is a prototype
on fake data, so there is nothing real on it.

Add `?gallery` to that URL for every component in every state.

## Layout

Two halves, one repo. They meet at the robot's topic names and nowhere else,
so they can be worked on at the same time.

| Folder | What it is | Who |
|---|---|---|
| `app/frontend` | The iPad app: React + TypeScript + Vite PWA | app side |
| `app/backend` | Log collector for test runs (not the robot) | app side |
| `robot/` | TurtleBot4: ROS 2 Jazzy, SLAM, rosbridge, FLIR | robot side |
| `docs/` | Design brief, specs, decisions log, dev plan | Both |

See [CONTRIBUTING.md](CONTRIBUTING.md) before your first commit.

## Run it

```bash
cd app/frontend
npm install
npm run dev -- --host     # then open the Network URL on the iPad
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server. `--host` exposes it on the Wi-Fi for the iPad. |
| `npm test` | The hard-rule tests (`app/frontend/src/__tests__`). |
| `npm run typecheck` | TypeScript, no emit. |
| `npm run build` | Typecheck, then production build into `dist/`. |

### On the iPad

1. Put the iPad and this machine on the same Wi-Fi.
2. Open the Network URL that `npm run dev -- --host` prints, in Safari.
3. Share → Add to Home Screen. It opens full screen, landscape only.
4. Lock the iPad to it with Guided Access (triple-click the side button).

### Test build controls

In a dev build a small **test** tab sits at the top of the screen. It drops the
link, drains both batteries and says the robot was picked up, so the states
that are hard to stage — signal lost, low battery, carried between floors —
can be shown and screenshotted without unplugging anything.

The event log is on in test builds: `window.scoutDownloadLog()` in the Safari
console hands you one JSON file of every tap, screen change and command with
timestamps and the scan ID.

## Where things are

| Path | What's in it |
|---|---|
| `docs/` | The design brief, specs, decisions log and dev plan, exported from the team's Google Doc. The Doc is the master copy. |
| `robot/` | The TurtleBot4 side: ROS 2 bringup, SLAM, rosbridge, FLIR. |
| `docs/architecture.md` | How the code is laid out and the boundaries it rests on. **Read this before adding a screen.** |
| `docs/open-questions.md` | What the team has not settled, and what the app assumes meanwhile. |
| `app/frontend/src/config/` | Every number: spec targets, layout geometry, and the placeholders that must be replaced. |
| `app/frontend/src/robot/` | The `RobotLink` interface, the fake robot, and the unimplemented rosbridge link. |
| `app/frontend/src/components/` | Buttons, floor map, joystick, sheets. |
| `app/frontend/src/screens/` | Ready, Map, Drive, and the sheets. |

## Hard rules

These are in `CLAUDE.md` and in the tests, and they are not style preferences:

- STOP is visible on every screen and works in 1 tap. It is its own command.
- Hold-to-drive: commands go out at 10 Hz while held, and **nothing** on
  release. The robot's own watchdog stops it when commands stop arriving.
- Nothing tappable is under 64 pt; critical controls are 116 pt.
- No text entry, ever, during a scan.
- Red means STOP and danger only. Colour is never the only signal.
- No maps or Home points are kept after a scan ends.

## Not built yet

- The rosbridge link. Topic names must be confirmed on the robot first; see
  `app/frontend/src/robot/RosRobotLink.ts`.
- The thermal feed. How FLIR ONE Pro frames reach ROS 2 is the biggest open
  technical question, so the camera view is drawn as an obviously disconnected
  instrument rather than a plausible-looking picture.
- A component gallery page.
