import { ScoutRobotLink } from "./ScoutRobotLink"
import type { RobotLink } from './RobotLink'
import { FakeRobotLink } from './FakeRobotLink'
import { RecordedRobotLink } from './RecordedRobotLink'
import { FeedRobotLink } from './FeedRobotLink'
import { BridgeRobotLink } from './BridgeRobotLink'
import { PiMapRobotLink } from './PiMapRobotLink'
import { PI_MAP_URL, ROBOT_URL } from '../config'

export const SOURCES = [
  {
    id: 'simulated',
    label: 'Simulated robot',
    detail: 'Practice driving in a test house.',
  },
  {
    id: 'recorded',
    label: 'Recorded feed',
    detail: 'Replay a saved run in the app.',
  },
  {
    id: 'live',
    label: 'Live feed',
    detail: 'Stream from the replay server or rosbridge.',
  },
  {
    id: 'ugv01',
    label: 'UGV01 robot',
    detail: 'Drive the robot through the laptop bridge.',
  },
  {
    id: 'pi',
    label: 'Pi lidar map',
    detail: 'LiDAR map with people detected by camera and radar.',
  },
  { id: "scout", label: "SCOUT", detail: "Drive with live LiDAR mapping." },
] as const

export type SourceId = (typeof SOURCES)[number]['id']

export function sourceInfo(id: SourceId) {
  return SOURCES.find((source) => source.id === id) ?? SOURCES[0]
}

export function createLink(id: SourceId): RobotLink {
  if (id === "scout") return new ScoutRobotLink(ugv01Url(), new URLSearchParams(pageSearch()).get("mapping") || import.meta.env.VITE_MAPPING_WS || `ws://${pageHost()}:9091/ws`)
  if (id === 'recorded') return new RecordedRobotLink()
  if (id === 'live') return new FeedRobotLink(liveFeedUrl())
  if (id === 'ugv01') return new BridgeRobotLink(ugv01Url())
  if (id === 'pi') return new PiMapRobotLink(PI_MAP_URL)
  return new FakeRobotLink()
}

export function liveFeedUrl(): string {
  const configured = import.meta.env.VITE_SYNTHETIC_WS
  if (configured) return configured
  const protocol = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${pageHost()}:9090/ws`
}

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

export function startingSource(): SourceId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const asked = params.get('source')
    if (isSource(asked)) {
      window.localStorage.setItem(KEY, asked)
      return asked
    }
    if (params.get('robot')) return 'ugv01'
    const saved = window.localStorage.getItem(KEY)
    if (isSource(saved)) return saved
  }
  return ROBOT_URL ? 'ugv01' : 'simulated'
}

export function rememberSource(id: SourceId): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, id)
}

function isSource(value: string | null): value is SourceId {
  return SOURCES.some((source) => source.id === value)
}
