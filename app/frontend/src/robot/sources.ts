import type { RobotLink } from './RobotLink'
import { FakeRobotLink } from './FakeRobotLink'
import { RecordedRobotLink } from './RecordedRobotLink'
import { FeedRobotLink } from './FeedRobotLink'

/**
 * Where the app's data comes from, as a choice the crew (or a panel) can see
 * and change.
 *
 * Three sources, one interface. Screens never learn which is running: they
 * ask the link, and the link says what it can do.
 */
export type SourceId = 'simulated' | 'recorded' | 'live'

export type SourceInfo = {
  id: SourceId
  label: string
  detail: string
  /** False where there is no robot to receive a command. */
  canDrive: boolean
}

/**
 * Recorded is first and is the default: it is the robot side's real data, so
 * the app opens showing what the robot actually produces rather than a house
 * the app made up. The simulated robot is still here, because it is the only
 * source that drives and stops, which usability tests need.
 */
export const SOURCES: SourceInfo[] = [
  {
    id: 'recorded',
    label: 'Recorded feed',
    detail: 'The robot side’s real map data, playing in the app. Nothing to run.',
    canDrive: false,
  },
  {
    id: 'simulated',
    label: 'Simulated robot',
    detail: 'Made-up house. The only source that drives and stops.',
    canDrive: true,
  },
  {
    id: 'live',
    label: 'Live feed',
    detail: 'A websocket: the replay server, or rosbridge on the robot.',
    canDrive: false,
  },
]

export function sourceInfo(id: SourceId): SourceInfo {
  return SOURCES.find((source) => source.id === id) ?? SOURCES[0]
}

export function createLink(id: SourceId): RobotLink {
  if (id === 'recorded') return new RecordedRobotLink()
  if (id === 'live') return new FeedRobotLink(liveFeedUrl())
  return new FakeRobotLink()
}

/**
 * The live feed's address: the page's own host on 9090, so an iPad on the
 * same Wi-Fi reaches the laptop without anyone editing a file.
 */
export function liveFeedUrl(): string {
  const configured = import.meta.env.VITE_SYNTHETIC_WS
  if (configured) return configured
  const host = typeof window === 'undefined' ? 'localhost' : window.location.hostname
  return `ws://${host}:9090/ws`
}

const KEY = 'scout.source'

/** The source the app opens on when nobody has chosen one. */
export const DEFAULT_SOURCE: SourceId = 'recorded'

/**
 * The chosen source survives a reload, so a demo set up before the room
 * filled up is still set up when it matters. `?source=simulated` wins, so a
 * link can be handed over with a particular source already selected.
 */
export function startingSource(): SourceId {
  if (typeof window !== 'undefined') {
    const asked = new URLSearchParams(window.location.search).get('source')
    if (isSource(asked)) {
      window.localStorage.setItem(KEY, asked)
      return asked
    }
    const saved = window.localStorage.getItem(KEY)
    if (isSource(saved)) return saved
  }
  return DEFAULT_SOURCE
}

export function rememberSource(id: SourceId): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, id)
}

function isSource(value: string | null): value is SourceId {
  return value === 'simulated' || value === 'recorded' || value === 'live'
}
