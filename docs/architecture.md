# Architecture

FireMap lives in `app/frontend`. The UGV01 bridge and the read-only fixture
server have their own setup guides. [UGV01](../ugv01/README.md) and [synthetic feed](../robot/README.md)

## The one rule

**Dependencies point downwards. Nothing lower ever imports from higher.**

```
  app/frontend/src/
  screens/      what a firefighter sees: Ready, Map, Drive, and the sheets
      │
  components/   the reusable parts: Button, FloorMap, Joystick, Sheet, …
      │
  state/        the app's own state: scan, floor, Home, which screen
      │
  robot/        robot links and sensor adapters
      │
  config/ lib/ styles/   numbers, small helpers, design tokens
```

Screens compose controls and read app state. The shell, navigation bar and
source picker also subscribe to the store. Robot adapters convert wire
messages into domain types and have no dependency on React.

## The layers

### `config/` — shared engineering and layout values

The app groups these values by source and purpose.

- `specs.ts` — values from `docs/specs.md` and the Decisions log, each with
  the clause it comes from. Every one is a preliminary target, so when testing
  confirms or changes one, it changes here and nowhere else.
- `layout.ts` — geometry that is not a design token: how much room the
  floating panels need, the corner view, the joystick. Exported to CSS as
  custom properties, so a number is never written in both a component and a
  stylesheet.
- `placeholders.ts` — stand-ins that must be replaced before real use. They
  live together so none of them can ship by accident inside a component.

Design tokens are deliberately **not** here. Colour, type, radius, spacing and
touch targets come from `docs/design/tokens.json` through `styles/tokens.ts`,
so the design doc stays their single source of truth.

### `robot/` — the robot, behind one interface

The source picker selects one `RobotLink` for each session. The simulated
robot supports interactive controls. The recorded and live WebSocket sources
provide read-only maps and poses. The UGV01 bridge accepts drive and STOP
commands and reports its path and battery. The planned TurtleBot 4 adapter
still needs confirmed topic names and message types.

Grid dimensions, resolution and origin come from the ROS occupancy message.
Robot positions use metres and headings use radians. The thermal and radar
feeds poll their own Pi services.

The Pi lidar map source (`PiMapRobotLink`) is read-only too. It polls the
Pi's `/api/map/grid` for the occupancy grid the Pi builds from its RPLIDAR,
the robot's position on it, and the people the Pi has placed on the map: the
thermal camera gives a person's direction, the LiDAR the distance that way,
and the radar confirms it and adds breathing while the robot is still. Ending
a scan clears the map on the Pi as well as in the app.

- Joystick release sends one zero-speed `/cmd_vel`. The bridge watchdog stops
  the tracks when commands stop arriving, including when an iPad loses its link.
- STOP sends `/scout/stop`. The UGV01 bridge also briefly blocks drive commands
  after it receives STOP.

### `state/` — one store

`ScoutStore` owns the active scan, Home point, selected floor and follow mode.
React reads its snapshots with `useSyncExternalStore`. The app persists the
selected source and the scan metadata needed for recovery. Maps, heat
observations and Home points live in memory during a scan.

### `components/` — controls and layout

Most controls take props. The joystick owns the 10 Hz timer so telemetry
re-renders cannot interrupt a held drive command. The shell connects STOP to
the store. Sheets use Radix Dialog for focus handling and announcements.

### `screens/` — screen composition

Screens wire controls to the store and manage local view state. The pieces
that are identical on every screen (status cluster, legend) live in
`screens/parts.tsx`, so "the same place on every screen" is one definition
rather than three copies.

## Rules that are structural, not stylistic

**STOP occupies the first cell in the top bar.** `AppShell` renders it above
the sheet scrim. Sheets use Radix's `modal={false}` to keep STOP reachable in
one tap. Keeping STOP in the same corner also keeps it clear of the joystick
and the operator's resting thumbs.

**Navigation is a pinned bottom bar.** Map and Drive, drawn by the shell like
STOP, in the same place on every screen, so getting between them never depends
on finding the right button on the screen you are on. Drive is therefore not
duplicated as a button on the Map screen.

The joystick is bottom-right, under the right thumb, since most people are
right-handed; the Home buttons sit bottom-left, clear of it.

**The URL says which screen is showing.** Hash routes (`#/ready`, `#/map`,
`#/drive`, `#/gallery`, `#/thermal`), because GitHub Pages would 404 on a refresh of
`/map`. The store changes screens by calling `navigateTo`, which the router
registers on mount, so the store stays free of React. Deep-linking into
`#/map` without a scan running lands on Ready rather than on an empty map.

**Disabled controls say why.** A dashed button with "No signal" or "Save Home
first" under it, never a greyed shape. Colour is never the only signal: every
state carries a word.

**The map is a background, the panels are the controls.** On a screen too
small for both, the panels keep their size — a 116 pt target is a physical
measurement — and the map keeps a minimum share underneath them.

## Testing

`src/__tests__` holds the checks that protect the hard rules: the tap budget,
no persistence after a scan ends, STOP being its own command, the joystick
sending one zero-speed command on release and nothing after. They are about
behaviour that must not regress, not about coverage.

## Integration status

- TurtleBot 4 control and ROS thermal transport await hardware bring-up.
- The FLIR Pi feed supplies Drive's images and temperature readout. The
  prototype keeps its experimental heat trail off by default. When enabled,
  the trail pairs a reading with the robot's pose and marks the camera's bearing.
  Locating the heat source also requires a range measurement. [Integration notes](open-questions.md)
- The component gallery is available at `#/gallery`.
