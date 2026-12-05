/**
 * The app's routes, in one place.
 *
 * Hash routes, not paths: GitHub Pages serves static files, so /map would be a
 * 404 on a refresh or a deep link. #/map always lands on index.html.
 *
 * The store changes screens by calling navigateTo, which the router registers
 * on mount. That keeps the store free of React while the URL stays the single
 * source of truth for which screen is showing.
 */

export const ROUTES = {
  ready: '/ready',
  map: '/map',
  drive: '/drive',
  gallery: '/gallery',
  thermal: '/thermal',
  radar: '/radar',
} as const

export type RouteName = keyof typeof ROUTES

let navigator: ((path: string) => void) | null = null

export function setNavigator(fn: ((path: string) => void) | null): void {
  navigator = fn
}

export function navigateTo(route: RouteName): void {
  navigator?.(ROUTES[route])
}
