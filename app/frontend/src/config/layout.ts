import layout from './layout.json'

/**
 * Layout geometry: the numbers the shell is built from.
 *
 * They live in layout.json, because two things need them. The stylesheets read
 * them as Tailwind utilities — `h-top-bar`, `w-rail`, `w-stop-cell` — from the
 * theme that scripts/build-tokens.mjs generates, and the few places that need
 * them in TypeScript (the map's own maths) import them here. Neither side
 * writes a number of its own.
 *
 * Design tokens are not here: colours, type, radii, spacing and touch targets
 * come from docs/design/tokens.json.
 */

/** One top bar, one docked rail, one bottom bar, the stage between them. */
export const SHELL = layout.shell

/** The size the designs were drawn at: iPad 11-inch landscape. */
export const REFERENCE_SIZE = { width: 1194, height: 834 } as const

/** Picture-in-picture map on the Drive screen. */
export const CORNER_VIEW = layout.cornerView

export const JOYSTICK_SIZE = layout.joystick.size
/** The Drive pad's width: wider than tall, so its label fits inside the bottom bar. */
export const JOYSTICK_PAD_WIDTH = layout.joystick.width
export const JOYSTICK_KNOB_RATIO = layout.joystick.knobRatio

/**
 * Breathing room around the floor plan inside the stage.
 *
 * It used to be large and lopsided, to keep the map clear of panels floating
 * over it. The shell gives the stage its own area now, so this is just margin.
 */
export const MAP_INSETS = {
  left: layout.mapInset,
  right: layout.mapInset,
  top: layout.mapInset,
  bottom: layout.mapInset,
} as const

/**
 * The room the Drive corner view takes from the top-right of the stage,
 * margin included, so a full-size map can be drawn clear of it.
 */
export const CORNER_VIEW_FOOTPRINT = {
  width: CORNER_VIEW.width + CORNER_VIEW.margin,
  height: CORNER_VIEW.height + CORNER_VIEW.margin,
} as const

/** The corner view has nothing floating over it, so it needs less. */
export const COMPACT_MAP_INSET = layout.compactMapInset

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
