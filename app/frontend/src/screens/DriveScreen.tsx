import { useState } from 'react'
import { AppShell, BarAction } from '../components/AppShell'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloorMap, heatColour } from '../components/FloorMap'
import { Icon } from '../components/Icon'
import { Joystick } from '../components/Joystick'
import { Sheet } from '../components/Sheet'
import { presenceWords } from '../components/ThermalCameraView'
import { FloorPicker, RobotStatus, TempReadout } from './parts'
import { navigateTo } from '../state/navigation'
import { store } from '../state/store'
import { thermalFeed, useThermal } from '../state/thermal'
import { useRobot, useScout } from '../state/useScout'
import { SPEED } from '../robot/types'
import { HOME_LABELS } from '../config'

const cameraModes = ['Split', 'Camera', 'Thermal'] as const
type CameraMode = (typeof cameraModes)[number]

/**
 * Manual control. Same frame as the Map screen, with the camera on the stage
 * and the map in the corner; tapping the corner swaps them.
 *
 * The joystick is bottom-right, under the right thumb, because most people
 * are right-handed. STOP is not down here at all: it is the top bar's first
 * cell, away from both thumbs, so it cannot be hit while driving.
 */
export function DriveScreen() {
  const { home, selectedFloor, speed, sheet } = useScout()
  const robot = useRobot()
  const [swapped, setSwapped] = useState(false)
  const [cameraMode, setCameraMode] = useState<CameraMode>('Split')

  const lost = robot?.signal === 'lost'
  const { canDrive, label: sourceLabel } = store.capabilities()
  const map = store.link.getMap(selectedFloor)

  // The first thermal camera is the one on the robot. Until its feed is up,
  // the camera view stays the disconnected instrument and the readout falls
  // back to the robot's own figure.
  const thermal = useThermal()
  const camera = thermal.cameras[0] ?? null
  const picture = camera
    ? `${thermalFeed.pictureUrl(camera.serial, 'thermal')}?t=${thermal.receivedAt ?? 0}`
    : null
  const visiblePicture = camera
    ? `${thermalFeed.pictureUrl(camera.serial, 'visible')}?t=${thermal.receivedAt ?? 0}`
    : null
  const hottest = camera?.maxTemp ?? robot?.hottestTemp ?? 20
  const cameraFrozen = lost || thermal.status === 'lost'
  const floors = store.link.getFloors()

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
      <AppShell
        status={<RobotStatus robot={robot} />}
        context={<TempReadout temp={hottest} />}
        rail={<FloorPicker floors={floors} selectedFloor={selectedFloor} robotFloor={robot?.floor} />}
        action={
          <>
            <BarAction
              icon="home"
              label="SET HOME"
              sublabel={!canDrive ? `${sourceLabel}: no robot` : lost ? 'No signal' : 'Saves this spot'}
              tone="home"
              disabled={!canDrive || lost}
              id="set-home"
              onPress={() => store.openSheet('saveHome')}
            />
            <BarAction
              icon="home"
              label="RETURN HOME"
              sublabel={
                !canDrive ? `${sourceLabel}: no robot` : !home ? 'Save Home first' : lost ? 'No signal' : 'Sends it back'
              }
              tone="home"
              disabled={!canDrive || !home || lost}
              id="return-home-drive"
              onPress={() => store.returnHome()}
            />
          </>
        }
        control={
          <>
            <div className="flex gap-1 rounded-button bg-surface-muted p-1.5" role="group" aria-label="Speed">
              {(['slow', 'fast'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`flex min-h-target min-w-28 flex-col items-center justify-center gap-0.5 rounded-chip text-label font-bold ${
                    speed === s
                      ? 'bg-floor-selected-bg text-floor-selected-text'
                      : 'bg-surface text-text-secondary'
                  }`}
                  aria-pressed={speed === s}
                  onClick={() => store.setSpeed(s)}
                >
                  {s === 'slow' ? 'Slow' : 'Fast'}
                  <span className="text-caption font-semibold">{SPEED[s].toFixed(2)} m/s</span>
                </button>
              ))}
            </div>
            <Joystick
              size={116}
              width={168}
              disabled={lost || !canDrive}
              onCommand={(forward, turn) => store.drive(forward, turn)}
              onRelease={() => {
                /* Nothing is sent on release. The robot's watchdog stops it. */
              }}
            />
          </>
        }
      >
        <div className="relative min-h-0 flex-1">
          {swapped ? (
            mapView(false)
          ) : (
            <CameraView temp={hottest} picture={picture} visiblePicture={visiblePicture} mode={cameraMode} frozen={cameraFrozen} />
          )}

          {/* The way to the thermal page, on the picture it belongs to. It is
              not a third nav tab: the bottom bar on this screen has no room
              for one without squeezing Home and the joystick. */}
          {camera && !swapped ? (
            <button
              type="button"
              className="absolute bottom-4 left-4 z-10 flex min-h-target items-center gap-3.5 rounded-button border-2 border-divider bg-surface px-4 text-left text-label font-bold text-text"
              data-control="drive-thermal"
              onClick={() => navigateTo('thermal')}
            >
              <Icon name="thermal" size={24} />
              <span className="flex flex-col">
                {presenceWords(camera)}
                <span className="text-caption font-semibold opacity-80">Thermal details</span>
              </span>
            </button>
          ) : null}

          {/* Corner view: tap to swap the big and small views. */}
          <button
            type="button"
            className="absolute right-4 top-4 z-10 h-corner-height w-corner-width overflow-hidden rounded-panel border-2 border-surface bg-map-background p-0"
            aria-label={swapped ? 'Show the camera full screen' : 'Show the map full screen'}
            onClick={() => setSwapped((s) => !s)}
          >
            <div className="absolute inset-0">
              {swapped ? <CameraView temp={hottest} picture={picture} frozen={cameraFrozen} small /> : mapView(true)}
            </div>
            <span className="absolute bottom-2 left-2 z-10 rounded-xl bg-surface px-3 py-1.5 text-caption font-bold">
              {swapped ? 'Camera' : `Floor ${selectedFloor} · tap to swap`}
            </span>
          </button>
        </div>
        {camera && !swapped ? (
          <div role="group" aria-label="Camera view" className="flex shrink-0 items-center justify-center gap-1 border-t border-divider bg-surface p-1.5">
            {cameraModes.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={cameraMode === mode}
                className={`min-h-target min-w-28 rounded-chip px-4 text-label font-bold ${
                  cameraMode === mode
                    ? 'bg-floor-selected-bg text-floor-selected-text'
                    : 'bg-surface-muted text-text-secondary'
                }`}
                onClick={() => setCameraMode(mode)}
              >
                {mode}
              </button>
            ))}
          </div>
        ) : null}
      </AppShell>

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
      description="The robot comes back here when you tap Return Home. Tap the way in you are standing at — kept only for this scan."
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
 * With a thermal feed, this is the live thermal picture with the normal
 * camera's picture beside it, each labelled, so the crew can tell what a warm
 * shape actually is. In the corner there is only room for the thermal one.
 * Without a feed it is drawn as an obviously disconnected instrument rather
 * than as a plausible-looking picture, which on a screen whose job is telling
 * the crew what is there would be the worst option of all.
 */
function CameraView({
  temp,
  picture = null,
  visiblePicture = null,
  mode = 'Thermal',
  frozen,
  small = false,
}: {
  temp: number
  /** Address of the latest thermal picture, or null when there is no feed. */
  picture?: string | null
  /** Address of the normal camera's latest picture, shown beside it. */
  visiblePicture?: string | null
  mode?: CameraMode
  frozen?: boolean
  small?: boolean
}) {
  if (picture) {
    const views = []
    if (mode !== 'Camera') views.push({ src: picture, label: 'Thermal' })
    if (mode !== 'Thermal' && visiblePicture) views.push({ src: visiblePicture, label: 'Normal camera' })
    return (
      <div
        className={`absolute inset-0 flex gap-0.5 overflow-hidden bg-camera-background ${
          frozen ? 'opacity-50 grayscale' : ''
        }`}
      >
        {views.map((view) => (
          <div key={view.label} className="relative min-w-0 flex-1">
            <img src={view.src} alt={`${view.label} picture`} className="absolute inset-0 size-full object-contain" />
            {!small ? (
              <span className="absolute left-4 top-4 rounded-xl bg-surface px-3 py-1.5 text-caption font-bold">
                {view.label}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className={`bg-grid-dark absolute inset-0 overflow-hidden bg-camera-background ${
        frozen ? 'opacity-50 grayscale' : ''
      }`}
    >
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
        <span
          className={`border-dashed opacity-50 ${small ? 'size-18 rounded-xl border-2' : 'size-44 rounded-3xl border-[3px]'}`}
          style={{ borderColor: heatColour(temp) }}
        />
      </div>
      {small ? null : (
        <div className="absolute bottom-6 left-1/2 flex max-w-md -translate-x-1/2 items-center gap-3.5 rounded-panel border border-white/15 bg-white/10 px-5 py-3.5 text-white">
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
