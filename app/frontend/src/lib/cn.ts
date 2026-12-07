import { extendTailwindMerge } from 'tailwind-merge'
import { tokens } from '../styles/tokens'

/** Register token font sizes so tailwind-merge keeps text colours when merging typography classes. */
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
