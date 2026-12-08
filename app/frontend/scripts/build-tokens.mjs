/**
 * Turns docs/design/tokens.json into a Tailwind theme.
 *
 * The design doc stays the single source of truth: change a colour or a touch
 * target there, run this, and every utility class in the app follows. Nothing
 * writes a hex code or a pixel size by hand.
 *
 * Runs before dev and build (see package.json), so the generated file is never
 * stale and never needs committing by hand.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// scripts/ -> app/frontend/ -> app/ -> repo root
const frontend = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = join(frontend, '..', '..')
const tokens = JSON.parse(readFileSync(join(root, 'docs/design/tokens.json'), 'utf8'))
const layout = JSON.parse(readFileSync(join(frontend, 'src/config/layout.json'), 'utf8'))

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

const lines = []
lines.push('/* GENERATED from docs/design/tokens.json by scripts/build-tokens.mjs.')
lines.push(' * Do not edit: change the tokens and run `npm run tokens`. */')
lines.push('')
lines.push('@theme {')

for (const [key, value] of Object.entries(tokens.color)) {
  if (typeof value === 'string') lines.push(`  --color-${kebab(key)}: ${value};`)
}
tokens.color.heatScale.forEach((stop, i) => lines.push(`  --color-heat-${i}: ${stop};`))

lines.push('')
for (const [key, value] of Object.entries(tokens.font.sizes)) {
  lines.push(`  --text-${kebab(key)}: ${value}px;`)
}
for (const [key, value] of Object.entries(tokens.font.weights)) {
  lines.push(`  --font-weight-${kebab(key)}: ${value};`)
}

lines.push('')
for (const [key, value] of Object.entries(tokens.radius)) {
  lines.push(`  --radius-${kebab(key)}: ${value}px;`)
}
for (const [key, value] of Object.entries(tokens.spacing)) {
  lines.push(`  --spacing-${kebab(key)}: ${value}px;`)
}

lines.push('')
lines.push(`  --spacing-target: ${tokens.touch.minTarget}px;`)
lines.push(`  --spacing-critical: ${tokens.touch.criticalTarget}px;`)
lines.push(`  --spacing-gap: ${tokens.touch.minGap}px;`)
for (const [key, value] of Object.entries(tokens.shadow)) {
  lines.push(`  --shadow-${kebab(key)}: ${value};`)
}

lines.push('')
lines.push('  /* Layout geometry, from src/config/layout.json: h-top-bar, w-rail, … */')
for (const [key, value] of Object.entries(layout.shell)) {
  lines.push(`  --spacing-${kebab(key)}: ${value}px;`)
}
lines.push(`  --spacing-corner-width: ${layout.cornerView.width}px;`)
lines.push(`  --spacing-corner-height: ${layout.cornerView.height}px;`)
lines.push(`  --spacing-corner-margin: ${layout.cornerView.margin}px;`)
lines.push(`  --spacing-details-panel: ${layout.detailsPanel.width}px;`)
lines.push(`  --spacing-joystick: ${layout.joystick.size}px;`)
lines.push(`  --spacing-joystick-pad: ${layout.joystick.width}px;`)
lines.push(`  --spacing-nav-tab: ${layout.navTab.width}px;`)
lines.push('}')
lines.push('')

const out = join(frontend, 'src/styles/tokens.generated.css')
writeFileSync(out, lines.join('\n'))
console.log(`tokens → ${out.replace(root + '/', '')}`)
