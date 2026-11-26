/**
 * Layout numbers that are not design tokens.
 *
 * Colours, type sizes, radii, spacing and touch targets live in
 * docs/design/tokens.json and are read through src/styles/tokens.ts. What is
 * left here is geometry: how much room the floating panels need, and how big
 * the corner view is. Change it here, not inside a component.
 */

/**
 * Breathing room around the floor plan inside the stage.
 *
 * It used to be large and lopsided, to keep the map clear of panels floating
 * over it. The shell gives the stage its own area now, so this is just margin:
 * the same on every side.
 */
export const MAP_INSETS = { left: 32, right: 32, top: 32, bottom: 32 } as const

/** The size the designs were drawn at: iPad 11-inch landscape. */
export const REFERENCE_SIZE = { width: 1194, height: 834 } as const

/** Small map inside the corner view: nothing floats over it. */
export const COMPACT_MAP_INSET = 16

/** Corner view on the Drive screen. */
export const CORNER_VIEW = { width: 320, height: 220 } as const

/** Floor rail: one critical-size button wide, plus its padding. */
export const FLOOR_RAIL_WIDTH = 144

/** Joystick diameter. Well above the 116 pt critical size. */
export const JOYSTICK_SIZE = 260

/** Knob diameter as a fraction of the pad. */
export const JOYSTICK_KNOB_RATIO = 0.26

/**
 * STOP: pinned in the top-left corner on every screen, and nothing else is
 * ever placed in that zone.
 *
 * Why the top-left corner:
 * - A corner is the fastest target on a screen to hit without looking: the
 *   two edges stop the finger for you, so the effective target is larger than
 *   the button (Fitts's law). This matters when the crew is watching the
 *   robot, not the iPad.
 * - Accidental touches cluster along the bottom and sides, where the hands
 *   grip the tablet and the thumbs rest while driving. STOP must never be hit
 *   by accident, so it goes in the band no hand rests in.
 * - Stable placement beats proximity for a rare, critical action: the hand
 *   goes to the same corner on every screen without searching.
 * - Safety guidance for e-stops (ISO 13850, ANSI/RIA R15.06 in spirit) is the
 *   same point: unobstructed, isolated from other controls, always in reach.
 *
 * STOP_ZONE is the exclusive area. Everything else on every screen starts
 * after it: see --layout-stop-zone-width / --layout-stop-zone-height.
 */
export const STOP_WIDTH = 240

/**
 * The shell: one top bar, one docked rail, one bottom bar, and the stage
 * between them. Every screen is laid out by these and nothing floats.
 *
 * STOP is the first cell of the top bar, flush into the corner, so it is both
 * part of the frame and impossible to mistake for a button someone placed.
 */
export const SHELL = {
  topBar: 116,
  bottomBar: 132,
  rail: 132,
  /** STOP's cell, the full height of the top bar. */
  stopCell: STOP_WIDTH,
} as const

/** The bottom nav bar: Map and Drive, pinned, same place on every screen. */
export const NAV_BAR_HEIGHT = 96

/** The Drive / Return Home stack on the Map screen, directly above STOP. */
export const ACTION_COLUMN_WIDTH = 300

/** The margin, shrunk if the stage is ever too small to afford it. */
export function mapInsetsFor(width: number, height: number) {
  const scaleX = Math.min(1, (width * 0.25) / (MAP_INSETS.left + MAP_INSETS.right))
  const scaleY = Math.min(1, (height * 0.25) / (MAP_INSETS.top + MAP_INSETS.bottom))
  return {
    left: MAP_INSETS.left * scaleX,
    right: MAP_INSETS.right * scaleX,
    top: MAP_INSETS.top * scaleY,
    bottom: MAP_INSETS.bottom * scaleY,
  }
}

/**
 * Layout constants the stylesheets need. Set once on :root, so a number lives
 * in this file and not in both a component and a CSS file.
 */
export function layoutVariables(): Record<string, string> {
  return {
    '--layout-action-column': `${ACTION_COLUMN_WIDTH}px`,
    '--layout-stop-width': `${STOP_WIDTH}px`,
    '--layout-top-bar': `${SHELL.topBar}px`,
    '--layout-bottom-bar': `${SHELL.bottomBar}px`,
    '--layout-rail': `${SHELL.rail}px`,
    '--layout-nav-height': `${NAV_BAR_HEIGHT}px`,
    '--layout-corner-width': `${CORNER_VIEW.width}px`,
    '--layout-corner-height': `${CORNER_VIEW.height}px`,
    '--layout-joystick': `${JOYSTICK_SIZE}px`,
    '--layout-rail-width': `${FLOOR_RAIL_WIDTH}px`,
    // Room anything along the bottom must leave for the joystick on the right.
    '--layout-sheet-clear-left': `${JOYSTICK_SIZE + 60}px`,
    '--layout-sheet-clear-right': `${JOYSTICK_SIZE + 60}px`,
  }
}
