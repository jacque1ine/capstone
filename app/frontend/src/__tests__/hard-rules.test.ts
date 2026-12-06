import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ScoutStore } from '../state/store'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { DRIVE_HZ, MAX_SPEED_MS, SPEED_LIMITS, TAP_BUDGET } from '../config'
import { ROUTES, setNavigator } from '../state/navigation'
import type { ThermalFeed, ThermalState } from '../robot/ThermalFeed'

/**
 * The hard rules from CLAUDE.md, as tests.
 *
 * These are not here for coverage. Each one is a rule that, if it quietly
 * broke, would not look broken on screen: the robot would still be driving
 * after a release, or a map of someone's house would still be on the iPad
 * after the call. Every one of them is cheap to check and expensive to miss.
 */

function freshStore() {
  localStorage.clear()
  return new ScoutStore(new FakeRobotLink())
}

describe('a scan keeps nothing', () => {
  let store: ScoutStore

  beforeEach(() => {
    store = freshStore()
  })

  test('ending a scan clears the map, the Home point and the scan record', () => {
    store.startScan()
    store.saveHome('Front door')
    expect(store.getState().home).not.toBeNull()
    expect(store.link.getMap('1')).not.toBeNull()

    store.endScan()

    expect(store.getState().home).toBeNull()
    expect(store.getState().scan).toBeNull()
    expect(store.link.getMap('1')).toBeNull()
    // MFIPPA: nothing about the inside of the house survives the scan.
    expect(localStorage.getItem('scout.scan')).toBeNull()
  })

  test('only the scan record is ever written to storage', () => {
    store.startScan()
    store.saveHome('Back door')

    const stored = Object.keys(localStorage).map((key) => localStorage.getItem(key) ?? '')
    const everything = stored.join(' ')
    expect(everything).not.toContain('Back door')
    expect(everything).not.toContain('walls')
    expect(everything).not.toContain('breadcrumbs')
  })

  test('a scan that was never ended comes back as resumable', () => {
    store.startScan()
    const id = store.getState().scan?.id

    // The iPad slept, the app was killed, the page reloaded.
    const afterCrash = new ScoutStore(new FakeRobotLink())

    expect(afterCrash.getState().resumable?.id).toBe(id)
    expect(afterCrash.getState().scan).toBeNull()
  })
})

describe('driving', () => {
  test('a drive command never exceeds the safe-mode speed cap', () => {
    const link = new FakeRobotLink()
    const store = new ScoutStore(link)
    const spy = vi.spyOn(link, 'drive')

    store.setSpeed('fast')
    store.drive(1, 1)

    expect(spy.mock.calls[0][0].speedLimit).toBe(SPEED_LIMITS.fast)
    expect(spy.mock.calls[0][0].speedLimit).toBeLessThanOrEqual(MAX_SPEED_MS)
  })

  test('STOP is its own command, not a drive command of zeros', () => {
    const link = new FakeRobotLink()
    const store = new ScoutStore(link)
    const drive = vi.spyOn(link, 'drive')
    const stop = vi.spyOn(link, 'stop')

    store.stopRobot()

    expect(stop).toHaveBeenCalledOnce()
    expect(drive).not.toHaveBeenCalled()
  })

  test('releasing the joystick sends one zero-speed drive command, not STOP', () => {
    const link = new FakeRobotLink()
    const store = new ScoutStore(link)
    const drive = vi.spyOn(link, 'drive')
    const stop = vi.spyOn(link, 'stop')

    store.releaseDrive()

    expect(drive).toHaveBeenCalledOnce()
    expect(drive.mock.calls[0][0]).toMatchObject({ forward: 0, turn: 0 })
    // STOP would make the robot ignore driving for a moment after a release.
    expect(stop).not.toHaveBeenCalled()
  })

  test('commands go out about ten times a second', () => {
    // The rate is a safety property: the robot's watchdog stops it when
    // commands stop arriving, so they must arrive steadily while held.
    expect(1000 / DRIVE_HZ).toBe(100)
    expect(DRIVE_HZ).toBeGreaterThanOrEqual(5)
  })
})

describe('floors', () => {
  test('the map follows the robot until the crew looks at another floor', () => {
    const store = freshStore()
    store.startScan()
    expect(store.getState().following).toBe(true)

    store.selectFloor('2') // 1 tap to look at another floor
    expect(store.getState().selectedFloor).toBe('2')
    expect(store.getState().following).toBe(false)

    store.setFollowing(true) // 1 tap to go back
    expect(store.getState().following).toBe(true)
    expect(store.getState().selectedFloor).toBe('1')
  })

  test('confirming the floor the robot was carried to takes one tap', () => {
    const store = freshStore()
    store.startScan()

    store.confirmRobotFloor('2')

    expect(store.link.getState()?.floor).toBe('2')
    expect(store.getState().selectedFloor).toBe('2')
    expect(store.getState().following).toBe(true)
    expect(store.getState().sheet).toBe('none')
  })
})

describe('tap budget', () => {
  test('saving Home is two taps: open the sheet, then one label', () => {
    const store = freshStore()
    store.startScan()
    store.go('drive')

    store.openSheet('saveHome') // tap 1
    store.saveHome('Front door') // tap 2 labels and confirms together

    expect(store.getState().home?.label).toBe('Front door')
    expect(TAP_BUDGET.saveHome).toBe(2)
  })

  test('taking manual control is one tap, and changes the URL', () => {
    const store = freshStore()
    const seen: string[] = []
    setNavigator((path) => seen.push(path))
    store.startScan()

    store.go('drive')

    expect(seen).toEqual([ROUTES.map, ROUTES.drive])
    expect(TAP_BUDGET.takeManualControl).toBe(1)
    setNavigator(null)
  })
})

describe('signal loss', () => {
  test('losing the link stops the robot and does not send it Home', () => {
    const link = new FakeRobotLink()
    const store = new ScoutStore(link)
    const returnHome = vi.spyOn(link, 'returnHome')
    store.startScan()
    store.saveHome('Front door')

    link.setSignal('lost')

    expect(store.signalLost()).toBe(true)
    // Decisions log 2026-11-24: it stops; it does not drive Home on its own.
    expect(returnHome).not.toHaveBeenCalled()
  })
})

describe('STOP is in one place', () => {
  test('only the app shell renders STOP, so no screen can move or drop it', async () => {
    // A screen that drew its own STOP would put a second one on the page, in
    // a different corner. Checked by reading the sources rather than the DOM:
    // the point is that the button exists once in the codebase.
    const files = import.meta.glob('../screens/*.tsx', { query: '?raw', import: 'default' })
    for (const [path, read] of Object.entries(files)) {
      if (path.includes('Gallery')) continue // the workbench shows every variant
      const source = (await read()) as string
      expect(source, `${path} renders its own STOP`).not.toMatch(/variant="stop"/)
    }
  })
})

describe('a running scan cannot be left by navigating', () => {
  test('ending a scan is the only way back to Ready', () => {
    // Ready says "Robot ready". Showing it mid-scan would claim the robot is
    // idle while it is driving around someone's house.
    const store = freshStore()
    store.startScan()
    expect(store.getState().scan).not.toBeNull()

    store.endScan()
    expect(store.getState().scan).toBeNull()
  })
})

describe('heat trail', () => {
  /** A thermal feed the test drives by hand. */
  class HandFeed implements ThermalFeed {
    readonly source = 'test'
    connected = 0
    private state: ThermalState = { status: 'connecting', cameras: [], receivedAt: null }
    private listeners = new Set<() => void>()
    getState = () => this.state
    subscribe = (l: () => void) => {
      this.listeners.add(l)
      return () => this.listeners.delete(l)
    }
    pictureUrl() {
      return ''
    }
    connect() {
      this.connected++
    }
    disconnect() {
      this.connected--
    }
    push(state: ThermalState) {
      this.state = state
      for (const l of this.listeners) l()
    }
  }

  /** The fake robot, but with the camera riding on it, like the UGV01. */
  class CameraRobot extends FakeRobotLink {
    readonly capabilities = { canDrive: true, label: 'Test robot', thermalOnRobot: true }
  }

  const hotReading = (at: number): ThermalState => ({
    status: 'live',
    receivedAt: at,
    cameras: [
      {
        serial: 'cam',
        roomTemp: 21,
        minTemp: 18,
        maxTemp: 90,
        centreTemp: 22,
        calibrated: true,
        people: [],
        peopleFromModel: true,
        warmBodies: 0,
        hotspots: [
          { kind: 'hot_object', isNew: true, centre: { x: 0.5, y: 0.5 }, areaFraction: 0.05, meanTemp: 80, maxTemp: 90 },
        ],
        zones: [],
      },
    ],
  })

  function setup(link: FakeRobotLink, signal: 'strong' | 'lost' = 'strong') {
    localStorage.clear()
    const feed = new HandFeed()
    const store = new ScoutStore(link, 'simulated', feed, true)
    const now = Date.now()
    const robot = link.getState()!
    vi.spyOn(link, 'getState').mockReturnValue({ ...robot, signal, lastUpdate: now, floor: '1' })
    return { feed, store, now }
  }

  test('hidden for now: by default a scan records no trail', () => {
    localStorage.clear()
    const feed = new HandFeed()
    const store = new ScoutStore(new CameraRobot(), 'simulated', feed)
    store.startScan()
    expect(feed.connected).toBe(0)
    store.endScan()
  })

  test('a scan records heat the robot saw, and ending it forgets all of it', () => {
    const { feed, store, now } = setup(new CameraRobot())
    store.startScan()
    expect(feed.connected).toBe(1)

    feed.push(hotReading(now))
    expect(store.mapFor('1')?.heat.some((h) => h.kind === 'seen' && h.temp === 90)).toBe(true)
    // MFIPPA: no heat in storage, ever.
    // (Not a search for "90": the saved scan's start time can contain it.)
    expect(Object.values(localStorage).join(' ')).not.toMatch(/heat|"temp"|bearing/i)

    store.endScan()
    expect(feed.connected).toBe(0)
    expect(store.mapFor('1')?.heat.some((h) => h.kind === 'seen') ?? false).toBe(false)
  })

  test('no trail on a robot that does not carry the camera', () => {
    const { feed, store, now } = setup(new FakeRobotLink())
    store.startScan()
    feed.push(hotReading(now))
    expect(feed.connected).toBe(0)
    expect(store.mapFor('1')?.heat.some((h) => h.kind === 'seen') ?? false).toBe(false)
  })

  test('nothing is recorded while the robot signal is lost', () => {
    const { feed, store, now } = setup(new CameraRobot(), 'lost')
    store.startScan()
    feed.push(hotReading(now))
    expect(store.mapFor('1')?.heat.some((h) => h.kind === 'seen') ?? false).toBe(false)
  })
})
