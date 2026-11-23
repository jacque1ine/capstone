# SCOUT iPad app: design brief (Direction A)

This brief tells you what to build and how it should look. Read it with `docs/design/tokens.json` and the images in `docs/design/screens/`. Where this brief and an image disagree, this brief wins: the images were drawn before some decisions were made.

## What the app is

One iPad controls one TurtleBot4 robot. Firefighters use it outside a burning house while the robot maps the inside one floor at a time. They watch the live map, drive the robot by hand when needed, save a Home point (usually the door they came in), send the robot back to Home, and can STOP it at any moment.

Prototype scope:

- One iPad paired to one robot. No sign-in, no station or truck selection, no dispatch link, no other iPads.
- A trip is one scan. Nothing is kept after a scan ends.
- Landscape iPad only, 1194 × 834 pt.

## Look and feel: Direction A

Reference image: `docs/design/screens/01-map-direction-A.png`. Source: `docs/design/source/map-direction-A.html` (open it in a browser and read the exact values).

- The map fills the whole screen. Everything else floats above it in white panels with rounded corners and a soft shadow (`radius`, `shadow` tokens).
- Light, high-contrast colours. Black text and black walls on white. Each colour has one job: amber is the robot and the main action, red is only STOP, blue is only Home, green is only "OK" status.
- Colour is never the only signal: every state also has a word or a shape.
- Same positions on every screen: scan info top-left, status top-right, floors on the left, actions bottom-right, legend bottom-left.
- No hidden gestures. Every action is a visible button. The joystick is the only drag.
- No typing, ever, during a scan.

Sizing fixes compared with the mock-up: the mock draws the floor buttons at 96 pt and STOP at 88 pt tall. Build them at 116 pt or more (`touch.criticalTarget`). Nothing tappable is smaller than 64 pt.

## Screens

### 1. Ready (app opens here)

- Map area shows the grid background with no map yet.
- Centre panel: robot status ("Ready", battery %, signal, self-check passed) and one big amber **START SCAN** button (at least 116 pt tall).
- Status cluster top-right, same as the Map screen.
- **Resume state:** if a scan was never ended (app crash, iPad slept, robot rebooted), show a big **RESUME SCAN** button with "Started 2:14 PM · 3 floors" under it, and a smaller secondary "Start new scan" button. Resume is 1 tap.

### 2. Map (home base during a scan)

Matches `01-map-direction-A.png`, with these changes:

- **Top-left panel:** no address or truck name (no dispatch link in the prototype). Show "Scan · started 2:14 PM" and the elapsed time. The **END SCAN** control lives here as a press-and-hold button (about 1.5 s, with a filling ring), so it can't be hit by accident. Ending clears the map and returns to Ready.
- **Status top-right:** Mapping / Signal / Robot battery. Add the thermal camera battery as its own item. Battery turns amber at 20%.
- **Floors on the left:** buttons for 2, 1 and B (support up to 4 floors). The selected floor is dark with white text. The floor the robot is on has an amber dot and the caption "Robot". The map follows the robot's floor automatically. Tapping another floor shows it and turns "Following" off; tapping "Following" turns it back on.
- **Map layers:** explored floor (white), walls (dark), guessed walls (dashed grey), not explored (hatched), stairs, breadcrumbs (dotted amber-brown), robot with heading cone, Home pin. Add a **heat layer** from the thermal camera, using the placeholder heat scale (never STOP red). Add "Heat" to the legend.
- **Actions bottom-right:** Drive (amber, opens Drive), Return Home (white with blue icon), STOP (red, always visible). Return Home is disabled until a Home is saved.

### 3. Floor confirmation (sheet)

Crews carry the robot between floors because the TurtleBot4 can't climb stairs. When the crew sets it down on a new floor, a sheet asks "Which floor is the robot on?" with large floor buttons. One tap sets it. Show this sheet from a "Robot moved floors" button near the floor rail, and automatically if the robot reports it was lifted (if that signal exists).

### 4. Drive

Inspired by robot controllers that make the camera the main view:

- Camera or thermal view fills the screen, with a small live map in the top-right corner (tap it to swap the big and small views).
- Temperature readout (hottest spot in view) near the top.
- **STOP** bottom-left under the left thumb, at least 116 pt.
- **Joystick** bottom-right under the right thumb: hold and drag to drive, let go and the robot stops. Send commands about 10 times a second while held; send nothing when released.
- **Speed toggle:** Slow 0.20 m/s, Fast 0.31 m/s.
- **SET HOME HERE** and **RETURN HOME** buttons (blue).
- Back to Map button top-left. Status cluster top-right.

### 5. Save Home (sheet over Drive)

Bottom sheet: "Save this spot as Home?" with four large labels: Front door, Back door, Side door, Garage. Tapping a label saves it (label and confirm are the same tap). Cancel button. Home is kept only for this scan.

### 6. Signal lost (state of the Map screen, not a separate page)

- A red banner replaces the top-left panel: "ROBOT SIGNAL LOST · 0:12" and "Robot stopped. Map frozen at last update."
- The map greys out, and the age of the data keeps counting.
- The robot **stops** (within 1 s). It does not drive Home on its own.
- Drive and Return Home turn into dashed disabled buttons. STOP stays live.
- The status cluster shows one red "No signal" item in place of the signal and mapping items. Never stack text on top of other text.
- When the link returns (target: within 5 s of the network coming back), the banner clears and the map goes live again.

## Tap budget (must hold)

| Task | Taps |
|---|---|
| Start a scan | 1 |
| Resume after a crash | 1 |
| See the floor the robot is on | 0 |
| Look at another floor | 1 |
| Confirm the robot's floor after carrying it | 1 |
| Take manual control | 1 |
| Save Home | 2 |
| Send the robot Home | 1 |
| Stop the robot | 1, from every screen |
| End a scan | 1 press-and-hold |

## Components to build first

Build these once and use them everywhere: Icon, Button (primary, home, stop, secondary, disabled; sizes sm/md/lg/xl), Status pill (neutral, ok, warn, bad), Floor button (selected, robot here, partial, not mapped), Choice tile (used for Home labels and floor confirmation), Floating panel, Floor map (live, frozen, empty floor), Joystick, Hold-to-confirm button (END SCAN).

## Talking to the robot

- The robot runs ROS 2 Jazzy. Use `rosbridge_suite` on the robot and `roslibjs` in the app.
- Subscribe to the map, robot position, battery, thermal data and connection state. Publish drive commands and STOP. Confirm the exact topic names and message types on the robot before coding against them; do not guess.
- Safety: STOP is its own command and always works. Add a watchdog on the robot side that stops it when drive commands stop arriving.
- Build everything against fake data first (a recorded or made-up map) so the interface can be finished without the robot.

## Logging (test builds only)

Log app events with timestamps and the scan ID: taps, screen changes, commands sent (with an ID the robot echoes back, to measure round-trip delay), map updates received, link lost and restored. Logging is off in the firefighter build.

## Specs to check against

See `docs/specs.md`. The ones the interface must hit: map shown within 500 ms and updated at least 5 times a second, command delay 200 ms or less, link-loss warning within 1 s, robot stops within 1 s of signal loss, controls at least 64 pt (critical 116 pt), text at least 15 pt (body 18 pt), contrast at least 7:1 for primary text.
