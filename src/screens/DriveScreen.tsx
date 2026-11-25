import { useState } from 'react'
import { Button } from '../components/Button'
import { Icon } from '../components/Icon'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorMap } from '../components/FloorMap'
import { Joystick } from '../components/Joystick'
import { Sheet } from '../components/Sheet'
import { RobotStatus, TempReadout } from './parts'
import { store } from '../state/store'
import { useRobot, useScout } from '../state/useScout'
import { SPEED } from '../robot/types'
import { HOME_LABELS } from '../config'
import { heatColour } from '../components/FloorMap'
import './DriveScreen.css'


/**
 * Manual control. The camera view fills the screen with the map in the corner;
 * tapping the corner swaps them.
 *
 * STOP sits bottom-left under the left thumb and the joystick bottom-right
 * under the right thumb, so the two-hand grip never crosses over itself and
 * STOP is never under the hand that is driving.
 */
export function DriveScreen() {
  const { home, selectedFloor, speed, sheet } = useScout()
  const robot = useRobot()
  const [swapped, setSwapped] = useState(false)

  const lost = robot?.signal === 'lost'
  const map = store.link.getMap(selectedFloor)

  const mapView = (compact: boolean) => (
    <FloorMap
      map={map}
      pose={robot && robot.floor === selectedFloor ? robot.pose : null}
      home={home}
      state={lost ? 'frozen' : 'live'}
      compact={compact}
    />
  )

  return (
    <>
      {swapped ? mapView(false) : <CameraView temp={robot?.hottestTemp ?? 20} frozen={lost} />}

      {/* Corner view: tap to swap the big and small views. */}
      <button
        type="button"
        className="corner-view"
        aria-label={swapped ? 'Show the camera full screen' : 'Show the map full screen'}
        onClick={() => setSwapped((s) => !s)}
      >
        <div className="corner-inner">
          {swapped ? <CameraView temp={robot?.hottestTemp ?? 20} frozen={lost} small /> : mapView(true)}
        </div>
        <span className="corner-label">{swapped ? 'Camera' : `Floor ${selectedFloor}`}</span>
      </button>

      <div className="slot slot-top-left">
        <div className="stack">
          <Button
            variant="secondary"
            size="sm"
            icon="back"
            label="Map"
            id="back-to-map"
            onPress={() => store.go('map')}
          />
          <TempReadout temp={robot?.hottestTemp ?? 20} />
        </div>
      </div>

      <div className="slot slot-top-right">
        <RobotStatus robot={robot} />
      </div>

      {/* Home controls: blue, and never beside STOP. Hidden while the Save
          Home sheet is open: the question replaces the button that asked it. */}
      <div className="drive-home-controls" hidden={sheet === 'saveHome'}>
        <FloatingPanel padded={false}>
          <div className="drive-home-inner">
            <Button
              variant="home"
              size="md"
              icon="home"
              label="SET HOME HERE"
              disabled={lost}
              disabledReason={lost ? 'No signal' : undefined}
              id="set-home"
              onPress={() => store.openSheet('saveHome')}
            />
            <Button
              variant="home"
              size="md"
              icon="home"
              label="RETURN HOME"
              disabled={!home || lost}
              disabledReason={!home ? 'Save Home first' : lost ? 'No signal' : undefined}
              id="return-home-drive"
              onPress={() => store.returnHome()}
            />
          </div>
        </FloatingPanel>
      </div>

      {/* Bottom-left, left thumb: STOP. */}
      <div className="slot slot-bottom-left safety-layer">
        <div className="drive-stop">
          <Button variant="stop" size="xl" icon="stop" label="STOP" id="stop-drive" onPress={() => store.stopRobot()} />
        </div>
      </div>

      {/* Bottom-right, right thumb: speed, then the joystick. */}
      <div className="slot slot-bottom-right">
        <div className="drive-right">
          <div className="speed-toggle" role="group" aria-label="Speed">
            <button
              type="button"
              className={`speed-btn${speed === 'slow' ? ' speed-on' : ''}`}
              aria-pressed={speed === 'slow'}
              onClick={() => store.setSpeed('slow')}
            >
              Slow
              <span>{SPEED.slow.toFixed(2)} m/s</span>
            </button>
            <button
              type="button"
              className={`speed-btn${speed === 'fast' ? ' speed-on' : ''}`}
              aria-pressed={speed === 'fast'}
              onClick={() => store.setSpeed('fast')}
            >
              Fast
              <span>{SPEED.fast.toFixed(2)} m/s</span>
            </button>
          </div>
          <Joystick
            disabled={lost}
            onCommand={(forward, turn) => store.drive(forward, turn)}
            onRelease={() => {
              /* Nothing is sent on release. The robot's watchdog stops it. */
            }}
          />
        </div>
      </div>

      <SaveHomeSheet open={sheet === 'saveHome'} />
    </>
  )
}

/**
 * Save Home: the label and the confirmation are the same tap, which is what
 * keeps Save Home at 2 taps. Home lives only for this scan.
 */
export function SaveHomeSheet({ open }: { open: boolean }) {
  return (
    <Sheet
      open={open}
      onClose={() => store.closeSheet()}
      title="Save this spot as Home?"
      description="The robot comes back here when you tap Return Home. Tap the way in you are standing at. Kept only for this scan."
      position="bottom"
      footer={
        <Button variant="secondary" size="sm" label="Cancel" id="home-cancel" onPress={() => store.closeSheet()} />
      }
    >
      {HOME_LABELS.map((label) => (
        <ChoiceTile key={label} icon="home" label={label} onPress={() => store.saveHome(label)} />
      ))}
    </Sheet>
  )
}

/**
 * The camera view.
 *
 * There is no feed yet: how FLIR ONE Pro frames reach ROS 2 is the biggest
 * open technical question (dev-plan Phase 0). So this is drawn as an obviously
 * disconnected view rather than as a plausible-looking picture. A placeholder
 * that looks like a real thermal image is the worst option on a screen whose
 * whole job is telling the crew what is actually there.
 */
function CameraView({ temp, frozen, small = false }: { temp: number; frozen?: boolean; small?: boolean }) {
  return (
    <div className={`camera-view${frozen ? ' camera-frozen' : ''}${small ? ' camera-small' : ''}`}>
      <div className="camera-grid" aria-hidden />
      <div className="camera-reticle" aria-hidden>
        <span style={{ borderColor: heatColour(temp) }} />
      </div>
      {small ? null : (
        <div className="camera-note">
          <Icon name="thermal" size={24} />
          <span>
            <strong>No camera feed</strong>
            Thermal view appears here once the FLIR camera is connected
          </span>
        </div>
      )}
    </div>
  )
}
