import { useState, type ReactNode } from 'react'
import { AppShell, BarAction } from '../components/AppShell'
import { Button } from '../components/Button'
import { ChoiceTile } from '../components/ChoiceTile'
import { FloorMap, heatColour } from '../components/FloorMap'
import { Icon } from '../components/Icon'
import { Joystick } from '../components/Joystick'
import { Sheet } from '../components/Sheet'
import { PresenceLine, ThermalDetails } from '../components/ThermalCameraView'
import { FloorPicker, RobotStatus, TempReadout } from './parts'
import { presence } from '../robot/presence'
import { useRadarPeople } from '../state/radar'
import { store } from '../state/store'
import { thermalFeed, useThermal } from '../state/thermal'
import { useNow, useRobot, useScout } from '../state/useScout'
import { SPEED } from '../robot/types'
import { HOME_LABELS } from '../config'

/** Which picture fills the stage, or null for both side by side. */
type Enlarged = 'thermal' | 'visible' | null

/**
 * Manual control. Same frame as the Map screen, with the camera on the stage
 * and the map in the corner; tapping the corner swaps them.
 *
 * The thermal and normal pictures sit side by side. Tapping one fills the
 * stage with it, and tapping it again goes back to both; the enlarged thermal
 * picture has its details beside it. Who is in view is in the top bar, next to
 * the hottest reading, so it never takes a tap to see.
 *
 * The joystick is bottom-right, under the right thumb, because most people
 * are right-handed. STOP is not down here at all: it is the top bar's first
 * cell, away from both thumbs, so it cannot be hit while driving.
 */
export function DriveScreen() {
  const { home, selectedFloor, speed, sheet } = useScout()
  const robot = useRobot()
  const [swapped, setSwapped] = useState(false)
  const [enlarged, setEnlarged] = useState<Enlarged>(null)
  const now = useNow()

  const lost = robot?.signal === 'lost'
  const { canDrive, label: sourceLabel } = store.capabilities()
  const map = store.mapFor(selectedFloor)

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
  // The radar adds to the camera's answer; it has no view of its own.
  const radarPeople = useRadarPeople(robot?.pose ?? null, now)
  const who = presence(camera, radarPeople)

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
        context={
          <>
            <TempReadout temp={hottest} />
            <span className="h-14 w-px shrink-0 bg-divider" aria-hidden />
            <PresenceLine presence={who} compact />
          </>
        }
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
              onRelease={() => store.releaseDrive()}
            />
          </>
        }
      >
        <div className="relative min-h-0 flex-1">
          {swapped ? (
            mapView(false)
          ) : (
            <CameraView
              temp={hottest}
              picture={picture}
              visiblePicture={visiblePicture}
              enlarged={enlarged}
              onToggle={(view) => setEnlarged((e) => (e === view ? null : view))}
              details={camera ? <ThermalDetails camera={camera} frozen={cameraFrozen} /> : null}
              frozen={cameraFrozen}
            />
          )}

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
 * shape actually is. Each picture is its own button: tapping one fills the
 * stage with it, and tapping it again brings both back. The enlarged thermal
 * picture has `details` beside it. In the corner there is only room for the
 * thermal picture, and it is not a button of its own.
 *
 * Without a feed it is drawn as an obviously disconnected instrument rather
 * than as a plausible-looking picture, which on a screen whose job is telling
 * the crew what is there would be the worst option of all.
 */
function CameraView({
  temp,
  picture = null,
  visiblePicture = null,
  enlarged = null,
  onToggle,
  details = null,
  frozen,
  small = false,
}: {
  temp: number
  /** Address of the latest thermal picture, or null when there is no feed. */
  picture?: string | null
  /** Address of the normal camera's latest picture, shown beside it. */
  visiblePicture?: string | null
  enlarged?: Enlarged
  onToggle?: (view: 'thermal' | 'visible') => void
  /** Shown beside the thermal picture when it is enlarged. */
  details?: ReactNode
  frozen?: boolean
  small?: boolean
}) {
  if (picture && small) {
    return (
      <div className={`absolute inset-0 overflow-hidden bg-camera-background ${frozen ? 'opacity-50 grayscale' : ''}`}>
        <img src={picture} alt="Thermal picture" className="absolute inset-0 size-full object-contain" />
      </div>
    )
  }

  if (picture) {
    const views = [
      { id: 'thermal' as const, src: picture, label: 'Thermal' },
      ...(visiblePicture ? [{ id: 'visible' as const, src: visiblePicture, label: 'Normal camera' }] : []),
    ].filter((view) => enlarged === null || enlarged === view.id)

    return (
      <div className="absolute inset-0 flex gap-0.5 overflow-hidden bg-camera-background">
        {enlarged === 'thermal' && details ? (
          <aside className="w-details-panel shrink-0 overflow-y-auto border-r border-divider bg-surface p-5">
            {details}
          </aside>
        ) : null}
        {views.map((view) => (
          <button
            key={view.id}
            type="button"
            className="relative min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0"
            aria-pressed={enlarged === view.id}
            aria-label={enlarged === view.id ? `${view.label}: show both pictures` : `${view.label}: fill the screen`}
            data-control={`camera-${view.id}`}
            onClick={() => onToggle?.(view.id)}
          >
            <img
              src={view.src}
              alt=""
              className={`absolute inset-0 size-full object-contain ${frozen ? 'opacity-50 grayscale' : ''}`}
            />
            {/* Bottom-left: the corner map covers the top-right of the
                normal camera's picture. */}
            <span className="absolute bottom-4 left-4 flex items-center gap-2 rounded-xl bg-surface px-3 py-1.5 text-caption font-bold text-text">
              {view.label}
              <span className="font-semibold text-text-secondary">
                · {enlarged === view.id ? 'tap for both' : 'tap to enlarge'}
              </span>
            </span>
          </button>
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
