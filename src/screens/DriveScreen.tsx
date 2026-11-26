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


/**
 * Manual control. The camera view fills the screen with the map in the corner;
 * tapping the corner swaps them.
 *
 * The joystick is bottom-right, under the right thumb, because most people
 * are right-handed. STOP is not down here at all: the app shell pins it
 * top-centre, away from both thumbs, so it is in the same place on every
 * screen and cannot be hit while driving.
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
        className="absolute right-screen-inset z-15 overflow-hidden rounded-panel border-[3px] border-surface bg-map-background p-0"
        style={{
          top: 'calc(var(--spacing-screen-inset) + var(--spacing-target) + var(--spacing-gap) + 8px)',
          width: 'var(--layout-corner-width)',
          height: 'var(--layout-corner-height)',
        }}
        aria-label={swapped ? 'Show the camera full screen' : 'Show the map full screen'}
        onClick={() => setSwapped((s) => !s)}
      >
        <div className="absolute inset-0">
          {swapped ? <CameraView temp={robot?.hottestTemp ?? 20} frozen={lost} small /> : mapView(true)}
        </div>
        <span className="absolute bottom-2.5 left-2.5 z-2 rounded-xl bg-surface px-3 py-1.5 text-caption font-bold">
          {swapped ? 'Camera' : `Floor ${selectedFloor}`}
        </span>
      </button>

      {/* The top band, right of STOP's corner. No back button: the nav bar
          at the bottom is how you get back to the map. */}
      <div
        className="pointer-events-none absolute right-screen-inset top-screen-inset z-15 flex items-start justify-between gap-gap [&>*]:pointer-events-auto"
        style={{ left: 'calc(var(--layout-stop-zone-width) + var(--spacing-gap))' }}
      >
        <TempReadout temp={robot?.hottestTemp ?? 20} />
        <RobotStatus robot={robot} />
      </div>

      {/* Home controls: bottom-left, clear of the joystick and the nav bar.
          Hidden while the Save Home sheet is open: the question replaces the
          button that asked it. */}
      <div className="absolute bottom-screen-inset left-screen-inset z-20 [&[hidden]]:hidden" hidden={sheet === 'saveHome'}>
        <FloatingPanel padded={false}>
          <div className="flex w-[300px] flex-col gap-gap p-3">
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

      {/* Bottom-right, right thumb: speed, then the joystick. */}
      <div className="absolute bottom-screen-inset right-screen-inset z-10">
        <div className="flex flex-col items-end gap-gap">
          <div className="flex gap-1 rounded-button bg-surface p-1.5 shadow-floating" role="group" aria-label="Speed">
            <button
              type="button"
              className={`flex min-h-target min-w-[118px] flex-col items-center justify-center gap-0.5 rounded-chip text-label font-bold ${
                speed === 'slow'
                  ? 'bg-floor-selected-bg text-floor-selected-text'
                  : 'bg-surface text-text-secondary'
              }`}
              aria-pressed={speed === 'slow'}
              onClick={() => store.setSpeed('slow')}
            >
              Slow
              <span className="text-caption font-semibold">{SPEED.slow.toFixed(2)} m/s</span>
            </button>
            <button
              type="button"
              className={`flex min-h-target min-w-[118px] flex-col items-center justify-center gap-0.5 rounded-chip text-label font-bold ${
                speed === 'fast'
                  ? 'bg-floor-selected-bg text-floor-selected-text'
                  : 'bg-surface text-text-secondary'
              }`}
              aria-pressed={speed === 'fast'}
              onClick={() => store.setSpeed('fast')}
            >
              Fast
              <span className="text-caption font-semibold">{SPEED.fast.toFixed(2)} m/s</span>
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
    <div
      className={`absolute inset-0 overflow-hidden bg-[#1b2029] bg-grid-dark ${
        frozen ? 'opacity-50 grayscale' : ''
      } ${small ? '[background-size:28px_28px]' : ''}`}
    >
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
        <span
          className={`rounded-3xl border-[3px] border-dashed opacity-50 ${small ? 'size-[72px] rounded-xl border-2' : 'size-[180px]'}`}
          style={{ borderColor: heatColour(temp) }}
        />
      </div>
      {small ? null : (
        <div
          className="absolute left-1/2 flex max-w-[440px] -translate-x-1/2 items-center gap-3.5 rounded-panel border border-[rgb(255_255_255_/_0.16)] bg-[rgb(255_255_255_/_0.1)] px-[22px] py-3.5 text-white"
          style={{ top: 'calc(50% + 110px)' }}
        >
          <Icon name="thermal" size={24} />
          <span className="flex flex-col text-caption font-semibold opacity-85">
            <strong className="text-label font-bold opacity-100">No camera feed</strong>
            Thermal view appears here once the FLIR camera is connected
          </span>
        </div>
      )}
    </div>
  )
}
