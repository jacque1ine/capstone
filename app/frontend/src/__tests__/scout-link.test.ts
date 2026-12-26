import { expect, it, vi } from 'vitest'
import { ScoutRobotLink } from '../robot/ScoutRobotLink'
import { BRIDGE_RECONNECT_MS } from '../config'

it('rotates overlays into grid axes and requires joystick release after control loss', () => {
  vi.useFakeTimers()
  const sockets: Socket[] = []
  class Socket {
    readyState = 1
    send = vi.fn()
    close = vi.fn()
    onclose?: () => void
    onmessage?: (e: { data: string }) => void
    constructor() {
      sockets.push(this)
    }
    receive(data: object) {
      this.onmessage?.({ data: JSON.stringify(data) })
    }
  }
  vi.stubGlobal('WebSocket', Socket)
  const link = new ScoutRobotLink('control', 'mapping')
  const controlPose = {
    op: 'publish',
    topic: '/pose',
    msg: {
      pose: {
        pose: {
          position: { x: 0, y: 0 },
          orientation: { x: 0, y: 0, z: 0, w: 1 },
        },
      },
    },
  }
  const drive = { forward: 1, turn: 0, speedLimit: 0.2 }
  try {
    link.connect()
    const [control, map] = sockets
    control.receive(controlPose)
    map.receive({
      type: 'map',
      width: 2,
      height: 1,
      cells_base64: '/2Q=',
      origin_m: { x: 1, y: 2 },
      resolution_m: 1,
      origin_rad: Math.PI / 2,
    })
    map.receive({
      type: 'pose',
      pose: { x_m: 1, y_m: 3, heading_rad: Math.PI / 2 },
      trail_m: [[1, 3]],
    })
    expect(link.getState()?.pose).toEqual({ x: 2, y: 2, theta: 0 })
    expect(link.getMap('1')?.breadcrumbs).toEqual([{ x: 2, y: 2 }])
    map.receive({ type: 'status', localized: false, stale: false })
    expect(link.getState()?.mapStatus).toBe('Pose lost')
    link.drive(drive)
    expect(control.send).toHaveBeenCalledOnce()
    control.onclose?.()
    vi.advanceTimersByTime(BRIDGE_RECONNECT_MS)
    const replacement = sockets[2]
    replacement.receive(controlPose)
    link.drive(drive)
    expect(replacement.send).not.toHaveBeenCalled()
    link.drive({ ...drive, forward: 0 })
    link.drive(drive)
    expect(replacement.send).toHaveBeenCalledTimes(2)
  } finally {
    link.disconnect()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
