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
