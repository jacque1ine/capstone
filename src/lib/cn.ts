import { extendTailwindMerge } from 'tailwind-merge'
import { tokens } from '../styles/tokens'

/**
 * Joins Tailwind classes, last one winning where two set the same property.
 *
 * It has to be taught our theme. tailwind-merge only knows Tailwind's own
 * scale, so `text-button-large` looks to it like a *colour* named
 * "button-large", and it would drop `text-on-stop` as a conflict — which is
 * exactly how STOP lost its white icon the first time. Listing the font sizes
 * from the tokens tells it which `text-*` classes are sizes and which are
 * colours.
 */
export const cn = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: Object.keys(tokens.font.sizes).map(kebab) }],
      'font-weight': [{ font: Object.keys(tokens.font.weights).map(kebab) }],
    },
  },
})

function kebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}
