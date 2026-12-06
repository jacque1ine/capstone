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

/**
 * The camera view is a drawing, not a feed. How FLIR ONE Pro frames reach
 * ROS 2 is the biggest open technical question (dev-plan Phase 0).
 */
export const CAMERA_IS_PLACEHOLDER = true

/**
 * Where the thermal page finds the Raspberry Pi the FLIR ONE Pro is plugged
 * into. This is the Pi's public HTTPS address (Tailscale Funnel), so the page
 * works from the GitHub Pages build and from any network, as long as the Pi
 * has internet. Override it for a build with VITE_THERMAL_URL: on the same
 * Wi-Fi as the Pi, http://flirpi.local:8000 works from the dev server with no
 * internet at all.
 * REPLACE once thermal data comes through rosbridge like everything else: this
 * is a second link to the robot, which the contract in robot/README.md does
 * not otherwise allow.
 */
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
 * When the radar's people count. The radar finds people by what moves, so
 * while the robot moves, walls look like people too. Its readings count only
 * once the robot has held still this long, which covers the radar's own 3 s
 * motion window plus a margin. "Still" allows this much drift in the pose
 * (odometry noise). To be checked on the real robot.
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
 * REPLACE: the UGV01 bridge does not report the hottest reading yet. This keeps
 * the readout from showing nonsense, but it is not a real reading. The Drive
 * screen shows the Pi thermal feed's own maximum when that feed is connected.
 * (The thermal camera's battery is not reported either; the bridge sends null
 * for it, which the status pill shows as a dash, never a made-up figure.)
 */
export const BRIDGE_HOTTEST_TEMP_PLACEHOLDER = 20

/**
 * The heat trail (src/robot/heatTrail.ts): where the robot's camera saw heat,
 * marked on its path. All of these are first guesses to test with real heat
 * sources and a real person in front of the camera.
 */
export const HEAT_TRAIL = {
  /** One mark per this many metres of path; a hotter reading nearby replaces it. */
  spacingM: 0.25,
  /** A camera reading and a robot position further apart than this are not paired, ms. */
  pairWindowMs: 500,
  /** Marked only this far above the camera's room temperature, °C... */
  aboveRoomC: 10,
  /** ...and never below this, so a cold house does not mark a radiator, °C. */
  minC: 35,
  /**
   * Hotter than a person can read. A patch the detector calls a person still
   * counts as heat above this: a person beside a fire, or a hot object the
   * detector got wrong. Missing either is worse than one extra mark.
   */
  personMaxC: 45,
  /** How the mark is drawn: a wedge this long, metres, clamped in pixels on screen. */
  markLengthM: 0.6,
  /** Half the wedge's opening, degrees. */
  markHalfAngleDeg: 18,
} as const

/**
 * FLIR ONE Pro thermal field of view across the picture, degrees (datasheet:
 * 55 x 43). Turns a hotspot's place in the picture into a bearing. Assumes the
 * camera faces straight ahead on the robot.
 */
export const THERMAL_HFOV_DEG = 55
