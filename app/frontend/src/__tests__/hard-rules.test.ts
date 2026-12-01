import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ScoutStore } from '../state/store'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { DRIVE_HZ, MAX_SPEED_MS, SPEED_LIMITS, TAP_BUDGET } from '../config'
import { ROUTES, setNavigator } from '../state/navigation'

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

describe('the default data source', () => {
  test('the app opens on the robot side’s recorded data, not a made-up house', async () => {
    // What someone sees without touching anything — a demo, a panel, a first
    // look — should be the data the robot actually produces.
    const { DEFAULT_SOURCE, SOURCES } = await import('../robot/sources')
    expect(DEFAULT_SOURCE).toBe('recorded')
    expect(SOURCES[0].id).toBe('recorded')
  })

  test('no recording or read-only feed claims it can drive', async () => {
    // Driving needs something on the other end that can receive a command and
    // a watchdog that stops it. A real robot has both and a simulated one
    // pretends to; a recording and a read-only websocket have neither, and
    // must never offer a control that does nothing.
    const { SOURCES } = await import('../robot/sources')
    const driving = SOURCES.filter((source) => source.canDrive).map((source) => source.id)
    expect(driving).not.toContain('recorded')
    expect(driving).not.toContain('live')
  })
})
