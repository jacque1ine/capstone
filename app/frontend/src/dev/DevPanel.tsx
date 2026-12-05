import { useState } from 'react'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { navigateTo } from '../state/navigation'
import { store } from '../state/store'
import { useRobot } from '../state/useScout'
import { downloadLog } from '../lib/log'

/**
 * Test-build only. Drops the link, drains the batteries and says the robot was
 * picked up, so the states that are hard to produce on purpose (signal lost,
 * low battery, carried between floors) can be shown to firefighters and
 * screenshotted without unplugging anything.
 *
 * It is not part of the firefighter build: App only renders it when logging is on.
 */
export function DevPanel() {
  const [open, setOpen] = useState(false)
  const robot = useRobot()
  const link = store.link instanceof FakeRobotLink ? store.link : null
  if (!link) return null

  if (!open) {
    return (
      <button
        type="button"
        className="absolute left-1/2 top-0 z-200 -translate-x-1/2 rounded-b-[10px] bg-text/75 px-3 py-0.5 font-mono text-[13px] text-white opacity-60"
        onClick={() => setOpen(true)}
      >
        test
      </button>
    )
  }

  return (
    <div className="absolute left-1/2 top-0 z-200 flex min-w-[420px] -translate-x-1/2 flex-col gap-1.5 rounded-b-[14px] bg-text/90 px-3.5 py-2.5 font-mono text-[13px] text-white [&_button]:rounded-lg [&_button]:bg-white/15 [&_button]:px-2.5 [&_button]:py-[5px] [&_button]:text-[13px] [&_button]:text-white">
      <div className="flex items-center justify-between gap-1.5">
        <strong>Test controls</strong>
        <button type="button" onClick={() => setOpen(false)}>
          hide
        </button>
      </div>
      <div className="flex items-center justify-between gap-1.5">
        <button type="button" onClick={() => link.setSignal('strong')}>
          Signal strong
        </button>
        <button type="button" onClick={() => link.setSignal('weak')}>
          Weak
        </button>
        <button type="button" onClick={() => link.setSignal('lost')}>
          Lose signal
        </button>
      </div>
      <div className="flex items-center justify-between gap-1.5">
        <button type="button" onClick={() => link.setBattery(18, 12)}>
          Batteries at 20%
        </button>
        <button type="button" onClick={() => link.setBattery(78, 46)}>
          Batteries full
        </button>
      </div>
      <div className="flex items-center justify-between gap-1.5">
        <button type="button" onClick={() => store.openSheet('floorConfirm')}>
          Robot lifted
        </button>
        <button type="button" onClick={() => downloadLog()}>
          Download log
        </button>
        <button type="button" onClick={() => navigateTo('thermal')}>
          Thermal page
        </button>
        <button type="button" onClick={() => navigateTo('radar')}>
          Radar page
        </button>
      </div>
      <div className="opacity-70">
        {robot
          ? `floor ${robot.floor} · ${robot.pose.x.toFixed(2)}, ${robot.pose.y.toFixed(2)} m · ${robot.signal}`
          : 'no robot'}
      </div>
    </div>
  )
}
