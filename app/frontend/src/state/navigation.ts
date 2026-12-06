/** Hash routes let GitHub Pages serve deep links from index.html. */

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
