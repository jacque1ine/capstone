import { afterEach, expect, test, vi } from 'vitest'
import { FeedRobotLink } from '../robot/FeedRobotLink'
import { liveFeedUrl } from '../robot/sources'
import { RecordedRobotLink } from '../robot/RecordedRobotLink'
import startMap from '../../../../robot/mock/fixtures/detailed/map.sample.json'
import endMap from '../../../../robot/mock/fixtures/detailed/map.revealed.json'
import pose from '../../../../robot/mock/fixtures/pose.sample.json'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('live snapshots change only on feed events, including a dropped connection', () => {
  vi.useFakeTimers()
  class Socket {
    send = vi.fn()
    close = vi.fn()
    onopen?: () => void
    onclose?: () => void
    onmessage?: (event: { data: string }) => void
  }
  const sockets: Socket[] = []
  vi.stubGlobal('WebSocket', class extends Socket {
    constructor() {
      super()
      sockets.push(this)
    }
  })
  const link = new FeedRobotLink('ws://feed.test/ws')
  try {
    link.connect()
    link.connect()
    expect(sockets).toHaveLength(1)
    const [socket] = sockets
    socket.onopen?.()
    socket.onmessage?.({ data: JSON.stringify(startMap) })
    socket.onmessage?.({ data: JSON.stringify(pose) })
    const live = link.getState()
    expect(live?.signal).toBe('strong')
    expect(link.getState()).toBe(live)
    expect(link.rates()).toEqual({ map: 1, pose: 1 })
    vi.advanceTimersByTime(1001)
    expect(link.rates()).toEqual({ map: 0, pose: 0 })

    socket.onclose?.()
    expect(link.getState()).toMatchObject({ signal: 'lost', lastUpdate: live?.lastUpdate })
    expect(link.getState()).toBe(link.getState())
    vi.advanceTimersByTime(2000)
    expect(sockets).toHaveLength(2)
    sockets[1].onopen?.()
    socket.onclose?.()
    expect(link.isConnected()).toBe(true)
    expect(link.getState()?.signal).toBe('strong')
  } finally {
    link.disconnect()
  }
})

test('the default live feed uses the transport allowed by the page', () => {
  for (const [protocol, transport] of [['https:', 'wss:'], ['http:', 'ws:']]) {
    vi.stubGlobal('window', { location: { protocol, hostname: 'feed.test' } })
    expect(liveFeedUrl()).toBe(`${transport}//feed.test:9090/ws`)
  }
})

test('a browser that refuses to open the live socket leaves the link disconnected', () => {
  vi.stubGlobal('WebSocket', class {
    constructor() {
      throw new DOMException('Connection blocked', 'SecurityError')
    }
  })
  const link = new FeedRobotLink('ws://feed.test/ws')
  link.connect()
  expect(link.isConnected()).toBe(false)
  expect(link.getState()).toBeNull()
  link.disconnect()
})

test('the recording follows the fixture route, reveals the room and loops', () => {
  vi.useFakeTimers()
  const link = new RecordedRobotLink()
  try {
    link.connect()
    const grid = () => Array.from(link.getMap('1')!.occupancy!.data)
    expect(grid()).toEqual(startMap.msg.data)
    expect(link.getMap('2')).toBeNull()
    expect(link.getState()?.pose).toEqual({ x: 0.75, y: 0.25, theta: Math.PI / 2 })
    vi.advanceTimersByTime(12_000)
    expect(link.getState()?.pose).toEqual({ x: 0.75, y: 1.25, theta: 0 })
    vi.advanceTimersByTime(4000)
    expect(grid()).toEqual(endMap.msg.data)
    vi.advanceTimersByTime(8000)
    expect(grid()).toEqual(startMap.msg.data)
    expect(link.getMap('1')?.breadcrumbs).toEqual([{ x: 0.75, y: 0.25 }])
  } finally {
    link.disconnect()
  }
})
