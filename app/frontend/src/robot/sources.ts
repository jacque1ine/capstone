import type { RobotLink } from './RobotLink'
import { FakeRobotLink } from './FakeRobotLink'
import { RecordedRobotLink } from './RecordedRobotLink'
import { FeedRobotLink } from './FeedRobotLink'
import { BridgeRobotLink } from './BridgeRobotLink'
import { ROBOT_URL } from '../config'

/**
 * Where the app's data comes from, as a choice the crew (or a panel) can see
 * and change.
 *
 * Four sources, one interface. Screens never learn which is running: they
 * ask the link, and the link says what it can do.
 */
export type SourceId = 'simulated' | 'recorded' | 'live' | 'ugv01'

export type SourceInfo = {
  id: SourceId
  label: string
  detail: string
  /** False where there is no robot to receive a command. */
  canDrive: boolean
}

export const SOURCES: SourceInfo[] = [
  {
    id: 'simulated',
    label: 'Simulated robot',
    detail: 'Made-up house, drives and stops. For usability tests.',
    canDrive: true,
  },
  {
    id: 'recorded',
    label: 'Recorded feed',
    detail: 'The robot team’s replay, playing in the app. Nothing to run.',
    canDrive: false,
  },
  {
    id: 'live',
    label: 'Live feed',
    detail: 'A websocket: the replay server, or rosbridge on the robot.',
    canDrive: false,
  },
  {
    id: 'ugv01',
    label: 'UGV01 robot',
    detail: 'The real robot, driven through the bridge on the laptop.',
    canDrive: true,
  },
]

export function sourceInfo(id: SourceId): SourceInfo {
  return SOURCES.find((source) => source.id === id) ?? SOURCES[0]
}

export function createLink(id: SourceId): RobotLink {
  if (id === 'recorded') return new RecordedRobotLink()
  if (id === 'live') return new FeedRobotLink(liveFeedUrl())
  if (id === 'ugv01') return new BridgeRobotLink(ugv01Url())
  return new FakeRobotLink()
}

/**
 * The live feed's address: the page's own host on 9090, so an iPad on the
 * same Wi-Fi reaches the laptop without anyone editing a file.
 */
export function liveFeedUrl(): string {
  const configured = import.meta.env.VITE_SYNTHETIC_WS
  if (configured) return configured
  return `ws://${pageHost()}:9090/ws`
}

/**
 * The UGV01 bridge's address: `?robot=` for this page load, then
 * VITE_ROBOT_URL for the build, then the page's own host on 9090 (where
 * ugv01/bridge/bridge.py listens by default).
 */
export function ugv01Url(search: string = pageSearch()): string {
  return new URLSearchParams(search).get('robot') || ROBOT_URL || `ws://${pageHost()}:9090/ws`
}

function pageHost(): string {
  return typeof window === 'undefined' ? 'localhost' : window.location.hostname
}

function pageSearch(): string {
  return typeof window === 'undefined' ? '' : window.location.search
}

const KEY = 'scout.source'

/**
 * The chosen source survives a reload, so a demo that was set up before the
 * room filled up is still set up when it matters. `?source=recorded` wins, so
 * a link can be handed to someone with the demo already selected. A
 * `?robot=` address picks the UGV01 for that page load; a VITE_ROBOT_URL build
 * starts on it unless another source was chosen before.
 */
export function startingSource(): SourceId {
  if (typeof window !== 'undefined') {
    const asked = new URLSearchParams(window.location.search).get('source')
    if (isSource(asked)) {
      window.localStorage.setItem(KEY, asked)
      return asked
    }
    if (new URLSearchParams(window.location.search).get('robot')) return 'ugv01'
    const saved = window.localStorage.getItem(KEY)
    if (isSource(saved)) return saved
  }
  return ROBOT_URL ? 'ugv01' : 'simulated'
}

export function rememberSource(id: SourceId): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, id)
}

function isSource(value: string | null): value is SourceId {
  return value === 'simulated' || value === 'recorded' || value === 'live' || value === 'ugv01'
}
