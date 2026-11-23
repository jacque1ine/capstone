# SCOUT iPad app

A landscape iPad web app (PWA) that controls one TurtleBot4 robot for Waterloo firefighters. The robot maps a house one floor at a time; the app shows the live map, lets a firefighter drive the robot, save a Home point, send it Home, and STOP it at any moment. SYDE 461/462 capstone prototype.

## Hard rules (never break these)

- STOP is visible on every screen and works in 1 tap. It is its own command, separate from driving.
- The joystick is hold-to-drive: send commands about 10 times a second while held, nothing when released. The robot stops within 1 s if commands stop arriving.
- Nothing tappable is smaller than 64 pt. STOP, Drive, Start scan and floor buttons are at least 116 pt.
- No text entry anywhere during a scan.
- Red means STOP and danger only. Amber is the robot and the main action. Blue is Home. Colour is never the only signal.
- Old data always says how old it is. When the link drops, grey out the map and show its age.
- Light, high-contrast theme. Text at least 15 pt, body 18 pt.
- No maps or Home points are kept after a scan ends.
- Logging is on only in test builds.

## Stack

- React + TypeScript + Vite, built as a PWA (full screen, landscape only).
- ROS 2 Jazzy on the robot, reached through `rosbridge_suite` with `roslibjs`.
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
- Build the components first, then the screens, all against fake data until the robot link exists.
- After building or changing a screen, run the app, screenshot it at 1194 × 834 and compare it with the matching image in `docs/design/screens/`.
- When a decision changes, say so; the team records it in the Decisions log.

## Running the app

(Fill in once set up: install command, dev server command, how to open it on the iPad, how to start rosbridge on the robot.)
