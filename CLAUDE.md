# SCOUT iPad app

FireMap is the landscape iPad app for the SCOUT firefighting robot prototype
(SYDE 461/462). It supports a simulated robot, a recorded replay, a read-only
WebSocket feed and a Waveshare UGV01 bridge.

## Hard rules (never break these)

- STOP is visible on every screen and works in 1 tap. It is its own command, separate from driving.
- The joystick is hold-to-drive: send commands about 10 times a second while held, then one zero-speed command on release and nothing after. The robot never depends on that zero: it stops by itself within 1 s if commands stop arriving.
- Nothing tappable is smaller than 64 pt. STOP, Drive, Start scan and floor buttons are at least 116 pt.
- No text entry anywhere during a scan.
- Red means STOP and danger only. Amber is the robot and the main action. Blue is Home. Colour is never the only signal.
- Old data always says how old it is. When the link drops, grey out the map and show its age.
- Light, high-contrast theme. Text at least 15 pt, body 18 pt.
- No maps or Home points are kept after a scan ends.
- Logging is on only in test builds.

## Stack

- React + TypeScript + Vite, built as a PWA (full screen, landscape only).
- The UGV01 bridge and the read-only feed use rosbridge-style JSON over WebSocket.
- Raspberry Pi services supply thermal and radar readings over HTTP(S).
- Confirm robot topic names and message types on the robot before using them. Never guess them.

## Context

- Design brief (what to build, screen by screen): @docs/design-brief.md
- Design tokens: `docs/design/tokens.json`
- Design images: `docs/design/screens/` (look at them before building any screen)
- Design source HTML with exact values: `docs/design/source/`
- Engineering specs: @docs/specs.md
- Decisions log: @docs/decisions.md
- Development plan: @docs/dev-plan.md

The team's Google Doc is the master copy of the specs, decisions and plan. The files in `docs/` are dated copies.

## How to work

- Build one feature at a time. Propose a plan before writing code.
- Build the components first, then the screens, all against fake data before testing with a live source.
- After building or changing a screen, run the app, screenshot it at 1194 × 834 and at the iPad Air's 1180 × 820, and compare it with the matching image in `docs/design/screens/`.
- When a decision changes, say so; the team records it in the Decisions log.

## Where things live

- `app/frontend` — the iPad app (this is where almost all app work happens).
- `app/backend` — the test-run log collector. Not the robot.
- `robot/` — TurtleBot 4 integration notes, the read-only WebSocket server and map fixtures.
- `ugv01/` — the Waveshare bridge, diagnostics and simulated chassis.
- `experiments/xm125-radar/` — radar tracking experiments and the Pi HTTP service.
- `docs/` — the specs, decisions log and design brief.

## Running the app

- From `app/frontend`: `npm install`, then `npm run dev -- --host`; open the Network URL on the iPad in Safari and Add to Home Screen.
- `npm test` runs the hard-rule checks in `src/__tests__`. `npm run build` typechecks and builds.
- Choose the data source on Ready. See `ugv01/README.md` for the bridge and `robot/README.md` for the synthetic feed. The TurtleBot 4 topic list in `src/robot/RosRobotLink.ts` still needs hardware confirmation.
- A **test** tab at the top of a dev build forces signal loss, low batteries and the floor sheet. `window.scoutDownloadLog()` exports the event log.

## Where to put things

- Every number goes in `app/frontend/src/config/` (spec targets, layout geometry, placeholders), never inline in a component.
- Colours, type, radii and touch sizes come from `docs/design/tokens.json`, never hard-coded.
- Read `docs/architecture.md` before adding a screen: dependencies point downwards, components never read the store, and `src/robot/` knows nothing about React.
- `docs/open-questions.md` lists what the team has not settled and what the app assumes meanwhile.
