import { Icon } from './Icon'
import { presence, type Presence } from '../robot/presence'
import type { ThermalCamera, ThermalHotspotKind } from '../robot/ThermalFeed'

const HOTSPOT_WORDS: Record<ThermalHotspotKind, string> = {
  person_like: 'Warm body',
  hot_object: 'Hot object',
  warm_area: 'Warm area',
}

/**
 * One thermal camera on the thermal page: its two pictures and what it is seeing.
 *
 * The pictures come from the feed as plain addresses; `tick` changes whenever
 * new readings arrive, which is what makes the browser fetch a fresh picture.
 * When `frozen`, the pictures are greyed out. The screen says how old they
 * are: this component never decides that for itself.
 */
export function ThermalCameraView({
  camera,
  thermalUrl,
  visibleUrl,
  tick,
  frozen = false,
}: {
  camera: ThermalCamera
  thermalUrl: string
  visibleUrl: string
  tick: number
  frozen?: boolean
}) {
  return (
    <section
      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(16rem,20rem)] gap-gap rounded-panel border border-divider bg-surface p-4"
      aria-label={`Thermal camera ${camera.serial}`}
    >
      <Picture src={`${thermalUrl}?t=${tick}`} label="Thermal" frozen={frozen} />
      <Picture src={`${visibleUrl}?t=${tick}`} label="Normal camera" frozen={frozen} />
      <ThermalDetails camera={camera} presence={presence(camera, null)} />
    </section>
  )
}

/**
 * What one camera is seeing, in words and figures: who is there, the
 * temperatures, and the warmest spots. Shown beside the pictures on the
 * thermal page, and beside the enlarged thermal picture on Drive.
 *
 * `presence` is worked out by the screen, which may add the radar to it.
 * Left out, the block is not drawn: Drive already shows it in its top bar.
 */
export function ThermalDetails({
  camera,
  presence: who,
  frozen = false,
}: {
  camera: ThermalCamera
  presence?: Presence
  frozen?: boolean
}) {
  const hottest = [...camera.hotspots].sort((a, b) => b.maxTemp - a.maxTemp).slice(0, 3)

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${frozen ? 'opacity-50' : ''}`}>
      {who ? <PresenceLine presence={who} /> : null}

      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-label">
        <Reading label="Hottest" value={`${Math.round(camera.maxTemp)}°C`} />
        <Reading label="Centre" value={`${Math.round(camera.centreTemp)}°C`} />
        <Reading label="Room" value={`${Math.round(camera.roomTemp)}°C`} />
      </dl>

      {camera.calibrated ? null : (
        <p className="m-0 flex items-start gap-2 text-caption font-semibold text-warn">
          <Icon name="warning" size={20} />
          Readings run high until the camera's first self-check
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-caption font-semibold uppercase tracking-wider text-text-secondary">
          Warm spots
        </span>
        {hottest.length === 0 ? (
          <span className="text-caption font-semibold text-text-secondary">None in view</span>
        ) : (
          hottest.map((spot, i) => (
            <span key={i} className="text-caption font-semibold">
              {HOTSPOT_WORDS[spot.kind]}
              {spot.isNew ? '' : ' (was already there)'} · {where(spot.centre)} ·{' '}
              {Math.round(spot.maxTemp)}°C
            </span>
          ))
        )}
      </div>

      <span className="mt-auto truncate text-caption font-semibold text-text-secondary">
        Camera {camera.serial}
      </span>
    </div>
  )
}

function Picture({ src, label, frozen }: { src: string; label: string; frozen: boolean }) {
  return (
    <figure className="relative m-0 self-start overflow-hidden rounded-chip bg-camera-background">
      <img
        src={src}
        alt={label}
        className={`block aspect-4/3 w-full object-cover ${frozen ? 'opacity-50 grayscale' : ''}`}
      />
      <figcaption className="absolute bottom-2 left-2 rounded-xl bg-surface px-3 py-1.5 text-caption font-bold">
        {label}
      </figcaption>
    </figure>
  )
}

/**
 * Whether somebody is there: the one thing a crew wants first. Always in
 * words, with a shape as well as a colour. It is a reading, not a button.
 */
export function PresenceLine({
  presence: who,
  compact = false,
}: {
  presence: Presence
  /** Smaller, to share the top bar with the temperature readout. */
  compact?: boolean
}) {
  return (
    <div className="flex min-w-0 items-center gap-3" role="status" aria-label={`${who.title}. ${who.detail}.`}>
      <span className={`shrink-0 ${who.someone ? 'text-warn' : 'text-text-tertiary'}`}>
        <Icon name={who.someone ? 'warning' : 'thermal'} size={compact ? 26 : 30} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={`truncate font-bold leading-tight ${compact ? 'text-body' : 'text-bar-title'}`}>{who.title}</span>
        <span className="truncate text-caption font-semibold text-text-secondary">{who.detail}</span>
      </span>
    </div>
  )
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="font-semibold text-text-secondary">{label}</dt>
      <dd className="m-0 font-bold">{value}</dd>
    </>
  )
}

/** "top left", "middle centre": where in the picture, in words. */
function where(centre: { x: number; y: number }): string {
  const row = centre.y < 1 / 3 ? 'top' : centre.y > 2 / 3 ? 'bottom' : 'middle'
  const column = centre.x < 1 / 3 ? 'left' : centre.x > 2 / 3 ? 'right' : 'centre'
  return `${row} ${column}`
}
