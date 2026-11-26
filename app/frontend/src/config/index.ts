/**
 * Every number the app depends on, in one place.
 *
 *   specs.ts        values from docs/specs.md and the Decisions log
 *   layout.ts       geometry that is not a design token
 *   placeholders.ts stand-ins that must be replaced before real use
 *
 * Design tokens (colour, type, radius, spacing, touch targets) are not here:
 * they come from docs/design/tokens.json through src/styles/tokens.ts, so the
 * design doc stays their single source of truth.
 */
export * from './specs'
export * from './layout'
export * from './placeholders'
