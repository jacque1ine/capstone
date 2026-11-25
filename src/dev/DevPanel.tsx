import { useState } from 'react'
import { FakeRobotLink } from '../robot/FakeRobotLink'
import { store } from '../state/store'
import { useRobot } from '../state/useScout'
import { downloadLog } from '../lib/log'
import './DevPanel.css'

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
      <button type="button" className="dev-tab" onClick={() => setOpen(true)}>
        test
      </button>
    )
  }

  return (
    <div className="dev-panel">
      <div className="dev-row">
        <strong>Test controls</strong>
        <button type="button" onClick={() => setOpen(false)}>
          hide
        </button>
      </div>
      <div className="dev-row">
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
      <div className="dev-row">
        <button type="button" onClick={() => link.setBattery(18, 12)}>
          Batteries at 20%
        </button>
        <button type="button" onClick={() => link.setBattery(78, 46)}>
          Batteries full
        </button>
      </div>
      <div className="dev-row">
        <button type="button" onClick={() => store.openSheet('floorConfirm')}>
          Robot lifted
        </button>
        <button type="button" onClick={() => downloadLog()}>
          Download log
        </button>
      </div>
      <div className="dev-readout">
        {robot
          ? `floor ${robot.floor} · ${robot.pose.x.toFixed(2)}, ${robot.pose.y.toFixed(2)} m · ${robot.signal}`
          : 'no robot'}
      </div>
    </div>
  )
}
