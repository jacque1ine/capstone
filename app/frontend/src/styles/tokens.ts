/**
 * The design tokens, for the code that needs them as values rather than as
 * classes: the SVG map's fills and strokes, and the heat scale.
 *
 * Everything else reads them as Tailwind utilities (`bg-surface`,
 * `min-h-critical`, `text-caption`), from the theme that
 * scripts/build-tokens.mjs generates out of this same file. One source of
 * truth: docs/design/tokens.json.
 */
import tokensJson from '../../../../docs/design/tokens.json'

export const tokens = tokensJson

export const color = tokens.color
export const font = tokens.font
export const touch = tokens.touch
export const radius = tokens.radius
export const spacing = tokens.spacing
export const device = tokens.device
