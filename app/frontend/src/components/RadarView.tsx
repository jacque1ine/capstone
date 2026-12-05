import { Icon } from './Icon'
import { RADAR_VIEW } from '../config'
import { useElementSize } from '../lib/useElementSize'
import type { RadarPerson, RadarState, RadarVital } from '../robot/RadarFeed'

/**
 * What the radar sees: a top-down view of its cone, and a reading per person.
 *
 * The radar measures distance and not direction, so nothing here is a dot.
 * A person is a band across the cone at their distance (everywhere they could
 * be), numbered to match their readings on the right. Fixed things that
 * reflect, walls and furniture, are lighter bands. Colour is never the only
 * signal: people carry a number, structures carry a label.
 *
 * When `frozen`, the view is greyed out. The screen says how old it is: this
 * component never decides that for itself.
 */
export function RadarView({ radar, frozen = false }: { radar: RadarState; frozen?: boolean }) {
  return (
    <section
      className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] gap-gap rounded-panel border border-divider bg-surface p-4"
      aria-label="Radar"
    >
      <Cone radar={radar} frozen={frozen} />

      <div className="flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto">
        <Presence people={radar.people} />

        {radar.simulated ? (
          <p className="m-0 flex items-start gap-2 text-caption font-semibold text-warn">
            <Icon name="warning" size={20} />
            Made-up readings: no radar is attached
          </p>
        ) : null}

        {/* Old readings are greyed with the drawing: they are as old as it is. */}
        <ol className={`m-0 flex list-none flex-col gap-3 p-0 ${frozen ? 'opacity-50' : ''}`}>
          {radar.people.map((person, i) => (
            <PersonReadings key={person.id} number={i + 1} person={person} settle={radar.settle} />
          ))}
        </ol>

        <p className="m-0 mt-auto text-caption font-semibold text-text-secondary">
          The radar measures distance, not direction: a band is everywhere that person could be.
          Pulse is a rough estimate.
        </p>
        <span className="truncate text-caption font-semibold text-text-secondary">
          Radar range {radar.range.near.toFixed(1)} to {radar.range.far.toFixed(1)} m
        </span>
      </div>
    </section>
  )
}

/** Whether somebody is there, in words: the same words wherever it is shown. */
export function radarPresenceWords(people: readonly RadarPerson[]): string {
  if (people.length === 0) return 'Nobody in range'
  return `${people.length} ${people.length === 1 ? 'person' : 'people'} in range`
}

/**
 * A breathing or pulse reading in words, including why there is not one yet.
 * Breathing and pulse need the person still, and a number that cannot be
 * trusted is not shown as a number.
 */
export function vitalWords(
  vital: RadarVital | null,
  person: Pick<RadarPerson, 'moving' | 'stillFor'>,
  settleFor: number,
  unit: string,
): { words: string; isReading: boolean } {
  if (person.moving) return { words: 'Moving', isReading: false }
  if (vital === null) {
    const wait = Math.ceil(settleFor - person.stillFor)
    return { words: wait > 0 ? `Hold still ${wait} s` : 'Reading…', isReading: false }
  }
  if (!vital.reliable) return { words: 'Not readable yet', isReading: false }
  return { words: `${Math.round(vital.perMinute)} ${unit}`, isReading: true }
}

/** The one thing a crew wants first: is somebody there. Always in words. */
function Presence({ people }: { people: readonly RadarPerson[] }) {
  const title = radarPresenceWords(people)
  const detail =
    people.length > 0 ? `Nearest at ${people[0].distance.toFixed(1)} m` : 'Radar is running'

  return (
    <div className="flex items-center gap-3.5" role="status" aria-label={`${title}. ${detail}.`}>
      <span className={people.length > 0 ? 'text-warn' : 'text-text-tertiary'}>
        <Icon name={people.length > 0 ? 'warning' : 'radar'} size={30} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-bar-title font-bold leading-tight">{title}</span>
        <span className="text-caption font-semibold text-text-secondary">{detail}</span>
      </span>
    </div>
  )
}

function PersonReadings({
  number,
  person,
  settle,
}: {
  number: number
  person: RadarPerson
  settle: RadarState['settle']
}) {
  const breathing = vitalWords(person.breathing, person, settle.breathing, 'breaths/min')
  const pulse = vitalWords(person.pulse, person, settle.pulse, 'beats/min')

  return (
    <li className="flex flex-col gap-1.5 rounded-chip border border-divider p-3">
      <span className="flex items-center gap-2.5 text-label font-bold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-text text-surface">
          {number}
        </span>
        Person {number} · {person.distance.toFixed(1)} m
      </span>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-label">
        <Reading label="Breathing" {...breathing} />
        <Reading label="Pulse" {...pulse} />
      </dl>
    </li>
  )
}

function Reading({ label, words, isReading }: { label: string; words: string; isReading: boolean }) {
  return (
    <>
      <dt className="font-semibold text-text-secondary">{label}</dt>
      <dd className={`m-0 ${isReading ? 'font-bold' : 'font-semibold text-text-secondary'}`}>{words}</dd>
    </>
  )
}

/** The top-down drawing. Sized from the room it is given, so it fits any iPad. */
function Cone({ radar, frozen }: { radar: RadarState; frozen: boolean }) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const { padding, labelGutter, ringStepM, bandWidth, structureWidth, badgeRadius, sensorSize } =
    RADAR_VIEW

  const half = radar.beamWidth / 2
  const far = radar.range.far
  const coneWidth = size.width - 2 * padding - labelGutter
  const coneHeight = size.height - 2 * padding - sensorSize - badgeRadius
  const ready = far > 0 && half > 0 && coneWidth > 0 && coneHeight > 0
  // Pixels per metre: as large as fits both ways.
  const scale = ready ? Math.min(coneHeight / far, coneWidth / (2 * far * Math.sin(half))) : 0
  const sensor = { x: padding + coneWidth / 2, y: size.height - padding - sensorSize }

  const at = (distance: number, angle: number) => ({
    x: sensor.x + distance * scale * Math.sin(angle),
    y: sensor.y - distance * scale * Math.cos(angle),
  })
  /** A band across the cone at one distance. */
  const band = (distance: number) => {
    const from = at(distance, -half)
    const to = at(distance, half)
    const r = distance * scale
    return `M${from.x} ${from.y}A${r} ${r} 0 0 1 ${to.x} ${to.y}`
  }

  const rings: number[] = []
  for (let r = Math.ceil(radar.range.near / ringStepM) * ringStepM; r <= far; r += ringStepM) {
    if (r > 0) rings.push(r)
  }

  return (
    <div
      ref={ref}
      className={`bg-grid relative min-h-0 min-w-0 overflow-hidden rounded-chip bg-map-background ${
        frozen ? 'opacity-50 grayscale' : ''
      }`}
    >
      {ready ? (
        <svg className="absolute inset-0" width={size.width} height={size.height} role="img" aria-label={coneSummary(radar)}>
          {/* What the radar can see. */}
          <path
            d={`M${sensor.x} ${sensor.y}L${at(far, -half).x} ${at(far, -half).y}A${far * scale} ${
              far * scale
            } 0 0 1 ${at(far, half).x} ${at(far, half).y}Z`}
            className="fill-map-floor stroke-map-wall-guessed"
            strokeWidth={1.5}
          />

          {rings.map((r) => {
            const left = at(r, -half)
            return (
              <g key={r}>
                <path d={band(r)} className="fill-none stroke-map-grid" strokeWidth={1.5} />
                <text
                  x={left.x - 10}
                  y={left.y}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="fill-map-label text-caption font-semibold"
                >
                  {r} m
                </text>
              </g>
            )
          })}

          {radar.structures.map((structure) => {
            const right = at(structure.distance, half)
            return (
              <g key={structure.distance}>
                <path
                  d={band(structure.distance)}
                  className="fill-none stroke-map-wall-guessed"
                  strokeWidth={structureWidth}
                  strokeLinecap="round"
                  opacity={0.45 + 0.55 * structure.strength}
                />
                <text
                  x={right.x + 12}
                  y={right.y}
                  dominantBaseline="central"
                  className="fill-map-label text-caption font-semibold"
                >
                  Wall or object · {structure.distance.toFixed(1)} m
                </text>
              </g>
            )
          })}

          {radar.people.map((person, i) => {
            // Badges alternate sides so two people close in distance stay readable.
            const badge = at(person.distance, (i % 2 === 0 ? -1 : 1) * (half / 3))
            return (
              <g key={person.id}>
                <path
                  d={band(person.distance)}
                  className="fill-none stroke-text"
                  strokeWidth={bandWidth}
                  strokeLinecap="round"
                />
                <circle
                  cx={badge.x}
                  cy={badge.y}
                  r={badgeRadius}
                  className="fill-text stroke-surface"
                  strokeWidth={3}
                />
                <text
                  x={badge.x}
                  y={badge.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-surface text-label font-bold"
                >
                  {i + 1}
                </text>
              </g>
            )
          })}

          <path
            d={`M${sensor.x} ${sensor.y - sensorSize / 2}l${sensorSize / 2} ${sensorSize}h${-sensorSize}z`}
            className="fill-robot stroke-robot-outline"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <text
            x={sensor.x + sensorSize}
            y={sensor.y + sensorSize / 2}
            dominantBaseline="central"
            className="fill-map-label text-caption font-semibold"
          >
            Radar on the robot
          </text>
        </svg>
      ) : null}
    </div>
  )
}

/** The drawing in words, for a screen reader. */
function coneSummary(radar: RadarState): string {
  const people = radar.people.map((p) => `${p.distance.toFixed(1)} metres`).join(', ')
  return `${radarPresenceWords(radar.people)}${people ? `, at ${people}` : ''}. ${
    radar.structures.length
  } fixed objects.`
}
