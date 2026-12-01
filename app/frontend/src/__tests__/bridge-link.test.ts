import { describe, expect, it, vi, afterEach } from 'vitest'
import { BridgeRobotLink, type SocketLike } from '../robot/BridgeRobotLink'
import { createRobotLink } from '../robot/createRobotLink'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { createLink, startingSource, ugv01Url } from '../robot/sources'
import { BRIDGE_TURN_RATE, STALE_AFTER_MS } from '../config'

class FakeSocket implements SocketLike {
  readyState = 1
  sent: any[] = []
  onopen: ((ev: unknown) => void) | null = null
  onclose: ((ev: unknown) => void) | null = null
  onerror: ((ev: unknown) => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.readyState = 3
  }
  receive(topic: string, msg: object) {
    this.onmessage?.({ data: JSON.stringify({ op: 'publish', topic, msg }) })
  }
}

function poseMsg(x: number, y: number, theta: number) {
  return {
    header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' },
    pose: {
      pose: {
        position: { x, y, z: 0 },
        orientation: { x: 0, y: 0, z: Math.sin(theta / 2), w: Math.cos(theta / 2) },
      },
      covariance: new Array(36).fill(0),
    },
  }
}

function linked() {
  const socket = new FakeSocket()
  const link = new BridgeRobotLink('ws://test', () => socket)
  link.connect()
  socket.onopen?.({})
  return { link, socket }
}

afterEach(() => vi.useRealTimers())

describe('BridgeRobotLink', () => {
  it('subscribes to pose and battery and advertises its commands', () => {
    const { socket, link } = linked()
    const ops = socket.sent.map((m) => `${m.op} ${m.topic}`)
    expect(ops).toContain('subscribe /pose')
    expect(ops).toContain('subscribe /battery_state')
    expect(ops).toContain('advertise /cmd_vel')
    expect(ops).toContain('advertise /scout/stop')
    link.disconnect()
  })

  it('drive sends one /cmd_vel in m/s and rad/s; releasing sends nothing', () => {
    const { socket, link } = linked()
    socket.sent = []
    link.drive({ forward: 0.5, turn: -1, speedLimit: 0.2 })
    expect(socket.sent).toHaveLength(1)
    expect(socket.sent[0].topic).toBe('/cmd_vel')
    expect(socket.sent[0].msg.linear.x).toBeCloseTo(0.1)
    expect(socket.sent[0].msg.angular.z).toBeCloseTo(-BRIDGE_TURN_RATE)
    link.disconnect()
  })

  it('STOP is its own command', () => {
    const { socket, link } = linked()
    socket.sent = []
    link.stop()
    expect(socket.sent).toEqual([{ op: 'publish', topic: '/scout/stop', msg: {} }])
    link.disconnect()
  })

  it('turns /pose and /battery_state into robot state and a breadcrumb map', () => {
    const { socket, link } = linked()
    expect(link.getState()).toBeNull()
    socket.receive('/pose', poseMsg(0, 0, 0))
    socket.receive('/pose', poseMsg(1, 0.5, Math.PI / 2))
    socket.receive('/battery_state', { voltage: 11.6, percentage: 0.72 })
    const state = link.getState()!
    expect(state.pose.x).toBeCloseTo(1)
    expect(state.pose.theta).toBeCloseTo(Math.PI / 2)
    expect(state.robotBattery).toBe(72)
    expect(state.signal).toBe('strong')
    const map = link.getMap('1')!
    expect(map.breadcrumbs).toHaveLength(2)
    expect(map.bounds.w).toBeGreaterThan(1)
    link.disconnect()
  })

  it('shows the link as lost when messages stop, or the socket closes', () => {
    vi.useFakeTimers()
    const { socket, link } = linked()
    socket.receive('/pose', poseMsg(0, 0, 0))
    vi.advanceTimersByTime(STALE_AFTER_MS + 600)
    expect(link.getState()!.signal).toBe('lost')

    socket.receive('/pose', poseMsg(0, 0, 0))
    expect(link.getState()!.signal).toBe('strong')
    socket.onclose?.({})
    expect(link.getState()!.signal).toBe('lost')
    link.disconnect()
  })

  it('ending a scan keeps nothing', () => {
    const { socket, link } = linked()
    socket.receive('/pose', poseMsg(0, 0, 0))
    link.startScan()
    link.endScan()
    expect(link.getMap('1')).toBeNull()
    link.disconnect()
  })
})

describe('createRobotLink', () => {
  it('uses the fake robot unless a robot address is given', () => {
    expect(createRobotLink('')).toBeInstanceOf(FakeRobotLink)
    expect(createRobotLink('?robot=ws://192.168.2.20:9090/ws')).toBeInstanceOf(BridgeRobotLink)
  })
})

describe('UGV01 source', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    window.localStorage.clear()
  })

  it('drives the UGV01 through the bridge', () => {
    expect(createLink('ugv01')).toBeInstanceOf(BridgeRobotLink)
  })

  it('takes the address from ?robot=, else the page host on 9090', () => {
    expect(ugv01Url('?robot=ws://192.168.2.20:9090/ws')).toBe('ws://192.168.2.20:9090/ws')
    expect(ugv01Url('')).toBe(`ws://${window.location.hostname}:9090/ws`)
  })

  it('starts on the UGV01 when the page is given a robot address', () => {
    window.localStorage.setItem('scout.source', 'recorded')
    window.history.replaceState(null, '', '/?robot=ws://192.168.2.20:9090/ws')
    expect(startingSource()).toBe('ugv01')
  })

  it('?source= still wins over ?robot=', () => {
    window.history.replaceState(null, '', '/?source=recorded&robot=ws://192.168.2.20:9090/ws')
    expect(startingSource()).toBe('recorded')
  })
})

describe('BridgeRobotLink reconnects cleanly', () => {
  it('an old socket closing late does not break the new one', () => {
    const sockets: FakeSocket[] = []
    const link = new BridgeRobotLink('ws://test', () => {
      const s = new FakeSocket()
      sockets.push(s)
      return s
    })
    link.connect()
    link.disconnect()
    link.connect()
    sockets[1].onopen?.({})
    sockets[0].onclose?.({}) // the first socket finishes closing after the second opened
    expect(sockets[1].sent.map((m) => `${m.op} ${m.topic}`)).toContain('subscribe /pose')
    sockets[1].receive('/pose', poseMsg(0, 0, 0))
    expect(link.getState()?.signal).toBe('strong')
    link.drive({ forward: 1, turn: 0, speedLimit: 0.2 })
    expect(sockets[1].sent.at(-1).topic).toBe('/cmd_vel')
    link.disconnect()
  })
})
