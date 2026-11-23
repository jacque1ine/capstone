/**
 * Single source of truth for every colour, size and radius: docs/design/tokens.json.
 * Nothing in this app may hard-code a colour or a touch size; import it from here.
 */
import tokensJson from '../../docs/design/tokens.json'

export const tokens = tokensJson

export const color = tokens.color
export const font = tokens.font
export const touch = tokens.touch
export const radius = tokens.radius
export const spacing = tokens.spacing
export const device = tokens.device

/** Flattens the tokens into CSS custom properties on :root. */
export function cssVariables(): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [key, value] of Object.entries(color)) {
    if (typeof value === 'string') vars[`--color-${kebab(key)}`] = value
  }
  color.heatScale.forEach((stop, i) => {
    vars[`--color-heat-${i}`] = stop
  })
  for (const [key, value] of Object.entries(font.sizes)) {
    vars[`--font-${kebab(key)}`] = `${value}px`
  }
  for (const [key, value] of Object.entries(font.weights)) {
    vars[`--weight-${kebab(key)}`] = String(value)
  }
  for (const [key, value] of Object.entries(radius)) {
    vars[`--radius-${kebab(key)}`] = `${value}px`
  }
  for (const [key, value] of Object.entries(spacing)) {
    vars[`--space-${kebab(key)}`] = `${value}px`
  }
  vars['--touch-min'] = `${touch.minTarget}px`
  vars['--touch-critical'] = `${touch.criticalTarget}px`
  vars['--touch-gap'] = `${touch.minGap}px`
  vars['--shadow-floating'] = tokens.shadow.floating
  return vars
}

function kebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(cssVariables())) {
    root.style.setProperty(name, value)
  }
}
