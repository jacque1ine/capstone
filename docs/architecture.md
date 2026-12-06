# Architecture

How the app is put together, and why. This is `app/frontend`; the robot side
is `robot/` and has its own README. Read this before adding a screen or a
feature; it is shorter than finding the rules out the hard way.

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
  robot/        the robot: one RobotLink interface, two implementations
      │
  config/ lib/ styles/   numbers, small helpers, design tokens
```

A component never reaches for the store. A screen never reaches past the store
into a ROS message. `robot/` has no idea React exists. Keeping this straight is
what lets the whole interface be built and judged on fake data, and what will
let the robot link be swapped in without touching a screen.

## The layers

### `config/` — every number

No value is written inline anywhere else. Three files, three kinds of number:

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

`RobotLink` is the only way the app talks to a robot. `FakeRobotLink` is a
robot that exists in the browser: it drives, it maps, its batteries drain, and
it can be made to drop its link. `RosRobotLink` is the real one, deliberately
unimplemented until the topic names are confirmed on the robot.

Units are metres, radians and seconds throughout. A ROS `OccupancyGrid` is
turned into `FloorMapData` inside the link, so no component ever learns what
ROS is.

Safety lives here, not in the UI:

- `stop()` is its own command, never a drive command with zeros.
- Releasing the joystick sends **nothing**. The robot's own watchdog stops it
  when commands stop arriving. A stop message cannot cover a dead tab, a
  dropped link or a sleeping iPad; the watchdog does.

### `state/` — one store

A small store with `useSyncExternalStore`, not a framework. It holds what the
app knows that the robot does not: which screen, the scan, the saved Home, the
selected floor, whether the map is following the robot.

The scan record is the only thing written to storage, so a crash can offer
RESUME SCAN. **No map and no Home point is ever persisted** (MFIPPA: interior
maps of private homes are personal information), and ending a scan clears all
three.

### `components/` — presentational, with one exception

Components take props and render. They never read the store. The exception is
`Joystick`, which owns its own 10 Hz timer because that rate is a safety
property, not a render concern.

Behaviour that is easy to get wrong and invisible when right — focus traps,
Escape, focus return, screen-reader announcements — comes from Radix
primitives. The look is entirely ours, from the tokens. We did not take a
styled kit: every control here is a custom size (116 pt) with custom states,
so a styled kit would be fought on every component rather than used.

### `screens/` — composition only

A screen wires components to the store and decides nothing else. The pieces
that are identical on every screen (status cluster, legend) live in
`screens/parts.tsx`, so "the same place on every screen" is one definition
rather than three copies.

## Rules that are structural, not stylistic

**There is exactly one STOP, and the app shell draws it.** `StopButton` is
rendered by `App`, pinned in the **top-left corner**, above the sheet scrim.
No screen renders STOP, so no screen can move it, forget it, or let a sheet
cover it; a test fails if a screen tries. This is also why sheets run with
Radix's `modal={false}`: a modal dialog makes everything underneath inert,
which would break the one rule that cannot break.

Why that corner, since it deviates from the mock-ups:

- A corner is the fastest target to hit without looking, because the two
  screen edges stop the finger for you (Fitts's law). The crew is watching
  the robot, not the iPad.
- Accidental touches cluster where the hands grip the tablet and the thumbs
  rest — the bottom and the sides. The top band is the one place no hand
  rests while driving, so STOP cannot be knocked by accident there.
- Safety guidance for e-stops says the same thing in other words:
  unobstructed, isolated from other controls, always in the same place.

**`STOP_ZONE` is exclusive.** Nothing else is ever placed in it. Screens start
their content after `--layout-stop-zone-width` / `-height`: the top band is a
single `.top-bar` row that begins to the right of the zone, and the floor rail
starts below it. If something new needs to go near the top-left, it does not
go there.

**Navigation is a pinned bottom bar.** Map and Drive, drawn by the shell like
STOP, in the same place on every screen, so getting between them never depends
on finding the right button on the screen you are on. Drive is therefore not
duplicated as a button on the Map screen.

The joystick is bottom-right, under the right thumb, since most people are
right-handed; the Home buttons sit bottom-left, clear of it.

**The URL says which screen is showing.** Hash routes (`#/ready`, `#/map`,
`#/drive`, `#/gallery`, `#/thermal`, `#/radar`), because GitHub Pages would 404 on a refresh of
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

## What is not built yet

- `RosRobotLink`: waiting on confirmed topic names (dev-plan Phase 3).
- The thermal feed through ROS 2. The FLIR ONE Pro streams from a Raspberry
  Pi, and `#/thermal` shows it over plain HTTP (`robot/PiThermalFeed.ts`,
  behind the `ThermalFeed` interface). The Drive camera view and its
  temperature readout read from it too. The heat layer on the map does not
  yet and is still a placeholder. See `docs/open-questions.md`.
- A component gallery page showing every component in every state.
