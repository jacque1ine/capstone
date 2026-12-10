/**
 * EVERYTHING IN THIS FILE IS A PLACEHOLDER. Replace it before the app is used
 * on a real call, and delete this file's entries as each one goes.
 *
 * It exists so that no stand-in value is buried in a component, where it would
 * ship by accident.
 */

/** Save Home labels. Confirm these with WFR: these are the doors we assumed. */
export const HOME_LABELS = ['Front door', 'Back door', 'Side door', 'Garage'] as const

/**
 * Heat blob radius in metres, low to high temperature. A reading only paints
 * a large blob when it is actually hot, so a warm-but-ordinary spot cannot
 * read as a fire.
 * REPLACE once the thermal-to-map projection exists: the real radius comes
 * from the camera's field of view and its distance to the surface, not from
 * the temperature (specs.md 3: alignment error <= 0.25 m).
 */
export const HEAT_RADIUS_M = { min: 0.5, max: 1.8 } as const

/** Temperature range the heat scale spans, Celsius. Placeholder, like the scale. */
export const HEAT_SCALE_RANGE_C = { low: 30, high: 150 } as const

/** Override the FLIR Pi base URL with VITE_THERMAL_URL for local testing. */
export const THERMAL_FEED_URL: string =
  import.meta.env.VITE_THERMAL_URL ?? 'https://flirpi.tail300ccd.ts.net'

/**
 * Where the app finds the Raspberry Pi the XM125 radar is plugged into:
 * the same Pi as the thermal camera, with the radar server
 * (experiments/xm125-radar/radard.py) mounted under /radar on its public HTTPS
 * address. Override it for a build with VITE_RADAR_URL: on the same Wi-Fi as
 * the Pi, http://flirpi.local:8001 works from the dev server with no internet.
 * REPLACE once radar data comes through rosbridge like everything else: like
 * the thermal feed, this is a second link to the robot.
 */
export const RADAR_FEED_URL: string =
  import.meta.env.VITE_RADAR_URL ?? 'https://flirpi.tail300ccd.ts.net/radar'

/**
 * Where the app finds the Pi's LiDAR map (the flir-pi server's /api/map/grid):
 * the same Pi as the thermal camera. Override it with VITE_PI_MAP_URL.
 * REPLACE once the map comes through rosbridge like the other robot sources.
 */
export const PI_MAP_URL: string = import.meta.env.VITE_PI_MAP_URL ?? THERMAL_FEED_URL

/**
 * A person mark on the map, metres: about a person's footprint. Placeholder;
 * the real spread comes from the camera's alignment error (specs.md 3).
 */
export const PERSON_MARK_RADIUS_M = 0.3

/**
 * The radar only counts once the robot has held still this long: while it
 * moves, walls look like people. Placeholder; measure on the robot.
 */
export const RADAR_STILL = { forS: 4, driftM: 0.02, driftRad: 0.035 } as const

/** Fake robot starting state, for builds with no robot attached. */
export const FAKE_ROBOT_START = {
  pose: { x: 7.1, y: 5.2, theta: 0.1 },
  floor: '1',
  robotBattery: 78,
  thermalBattery: 46,
  hottestTemp: 118,
} as const

/**
 * The robot's footprint as a circle, metres: the map marker's body and the
 * simulated robot's bumper. The TurtleBot4 is 0.339 m wide (specs.md 6).
 * REPLACE with the UGV01's measured size.
 */
export const ROBOT_RADIUS_M = 0.17

/** How often the fake robot publishes. Matches a rosbridge feed at 10 Hz. */
export const FAKE_PUBLISH_MS = 100

/** Turn rate the fake robot spins at, rad/s, so driving it feels like driving. */
export const FAKE_TURN_RATE = 1.2

/**
 * The UGV01 bridge address (BridgeRobotLink). Empty means the page's own host
 * on 9090. Set it for a build with VITE_ROBOT_URL, or for one page load with
 * ?robot=ws://<laptop-ip>:9090/ws; either picks the UGV01 source at start
 * (see src/robot/sources.ts).
 */
export const ROBOT_URL: string = import.meta.env.VITE_ROBOT_URL ?? ''

/** Turn rate at full joystick deflection, rad/s. Same feel as the fake robot. */
export const BRIDGE_TURN_RATE = 1.2

/** How long to wait before reconnecting to the bridge after the link drops, ms. */
export const BRIDGE_RECONNECT_MS = 2000

/** A new breadcrumb is dropped every this many metres of travel. */
export const BRIDGE_BREADCRUMB_SPACING_M = 0.05

/** Space shown around the robot's path on the map, metres. */
export const BRIDGE_MAP_MARGIN_M = 1.5

/**
 * REPLACE: the UGV01 bridge does not report the hottest reading yet. Drive
 * shows the Pi thermal feed's maximum when that feed is connected.
 */
export const BRIDGE_HOTTEST_TEMP_PLACEHOLDER = 20

/**
 * Hidden until the marks get their own look: they share the robot's amber and
 * sit on its heading cone. Set to true to record and draw the trail again.
 */
export const SHOW_HEAT_TRAIL = false

/** Heat trail (src/robot/heatTrail.ts). First guesses, to test with real heat and people. */
export const HEAT_TRAIL = {
  /** One mark per this many metres of path; a hotter reading nearby replaces it. */
  spacingM: 0.25,
  /** A camera reading and a robot position further apart than this are not paired, ms. */
  pairWindowMs: 500,
  /** Marked only this far above the camera's room temperature, °C... */
  aboveRoomC: 10,
  /** ...and never below this, so a cold house does not mark a radiator, °C. */
  minC: 35,
  /** Hotter than a person can read: above this, even a "person" counts as heat. */
  personMaxC: 45,
  /** How the mark is drawn: a wedge this long, metres, clamped in pixels on screen. */
  markLengthM: 0.6,
  /** Half the wedge's opening, degrees. */
  markHalfAngleDeg: 18,
} as const

/** FLIR ONE Pro horizontal field of view, degrees (datasheet 55 x 43). Assumes it faces straight ahead. */
export const THERMAL_HFOV_DEG = 55
