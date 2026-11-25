import { useState } from 'react'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloatingPanel } from '../components/FloatingPanel'
import { FloorMap } from '../components/FloorMap'
import { Joystick } from '../components/Joystick'
import { Sheet } from '../components/Sheet'
import { RobotStatus, TempReadout } from './parts'
import { store } from '../state/store'
import { useRobot, useScout } from '../state/useScout'
import { SPEED } from '../robot/types'
import { heatColour } from '../components/FloorMap'
import './DriveScreen.css'

const HOME_LABELS = ['Front door', 'Back door', 'Side door', 'Garage']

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
      width={compact ? 320 : 1194}
      height={compact ? 220 : 834}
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

      {/* Home controls: blue, and never beside STOP. */}
      <div className="drive-home-controls">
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
      <div className="slot slot-bottom-left">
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

      {sheet === 'saveHome' ? <SaveHomeSheet /> : null}
    </>
  )
}

/**
 * Save Home: the label and the confirmation are the same tap, which is what
 * keeps Save Home at 2 taps. Home lives only for this scan.
 */
export function SaveHomeSheet() {
  return (
    <Sheet
      title="Save this spot as Home?"
      subtitle="The robot comes back here when you tap Return Home. Kept only for this scan."
      footer={
        <Button variant="secondary" size="sm" label="Cancel" id="home-cancel" onPress={() => store.closeSheet()} />
      }
    >
      {HOME_LABELS.map((label) => (
        <ChoiceTile key={label} label={label} onPress={() => store.saveHome(label)} />
      ))}
    </Sheet>
  )
}

/**
 * Placeholder for the camera or thermal view until the FLIR ONE Pro reaches
 * ROS 2 (dev-plan Phase 0, the biggest technical unknown). It is drawn from
 * the heat scale so the colours on screen are already the ones that will ship.
 */
function CameraView({ temp, frozen, small = false }: { temp: number; frozen?: boolean; small?: boolean }) {
  return (
    <div className={`camera-view${frozen ? ' camera-frozen' : ''}${small ? ' camera-small' : ''}`}>
      <div className="camera-blob" style={{ background: heatColour(temp) }} />
      <div className="camera-blob camera-blob-2" style={{ background: heatColour(temp * 0.6) }} />
      {small ? null : <span className="camera-note">Camera view · placeholder until the thermal feed is wired up</span>}
    </div>
  )
}
