import type { RobotLink } from './RobotLink'
import { FakeRobotLink } from './FakeRobotLink'
import { BridgeRobotLink } from './BridgeRobotLink'
import { ROBOT_URL } from '../config'

/**
 * Which robot the app talks to.
 *
 *   no setting                      FakeRobotLink (the default, and what GitHub Pages runs)
 *   ?robot=ws://<laptop-ip>:9090/ws BridgeRobotLink to that address, for this page load
 *   VITE_ROBOT_URL=ws://...         BridgeRobotLink for a whole build
 */
export function createRobotLink(search: string = pageSearch()): RobotLink {
  const url = robotUrl(search)
  return url ? new BridgeRobotLink(url) : new FakeRobotLink()
}

/** The robot bridge address from the page or the build, or '' when there is none. */
export function robotUrl(search: string = pageSearch()): string {
  return new URLSearchParams(search).get('robot') || ROBOT_URL
}

function pageSearch(): string {
  return typeof window === 'undefined' ? '' : window.location.search
}
