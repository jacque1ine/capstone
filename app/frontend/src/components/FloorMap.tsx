import { useMemo } from 'react'
import { gridBounds, rasterise } from '../robot/occupancy'
import type { FloorMapData, HomePoint, PersonMark, Pose } from '../robot/types'
import { color } from '../styles/tokens'
import { useElementSize } from '../lib/useElementSize'
import {
  COMPACT_MAP_INSET,
  HEAT_RADIUS_M,
  HEAT_SCALE_RANGE_C,
  HEAT_TRAIL,
  PERSON_MARK_RADIUS_M,
  REFERENCE_SIZE,
  ROBOT_RADIUS_M,
  mapInsetsFor,
} from '../config'

export type MapState = 'live' | 'frozen' | 'empty'

export function FloorMap({
  map,
  pose,
  home,
  state = 'live',
  showHeat = true,
  compact = false,
  reserveTopRight = null,
}: {
  map: FloorMapData | null
  pose: Pose | null
  home: HomePoint | null
  state?: MapState
  showHeat?: boolean
  /** Small view, e.g. the corner map on Drive: no room is needed for panels. */
  compact?: boolean
  /** A box floating over the stage's top-right corner that the floor must stay clear of. */
  reserveTopRight?: { width: number; height: number } | null
}) {
  // The map is drawn at whatever size it actually has, so one layout covers
  // every iPad, split screen and desktop browser.
  const [containerRef, size] = useElementSize<HTMLDivElement>()
  const width = size.width || REFERENCE_SIZE.width
  const height = size.height || REFERENCE_SIZE.height

  // Painted once per grid, not once per frame: the robot moving must not
  // repaint 160,000 cells.
  const raster = useMemo(() => {
    if (!map?.occupancy) return null
    const url = rasterise(map.occupancy)
    return url ? { url, bounds: gridBounds(map.occupancy) } : null
  }, [map?.occupancy])

  const view = useMemo(() => {
    if (!map) return null
    // Fit the floor into the screen, leaving room for the floating panels.
    const base = compact
      ? { left: COMPACT_MAP_INSET, right: COMPACT_MAP_INSET, top: COMPACT_MAP_INSET, bottom: COMPACT_MAP_INSET }
      : mapInsetsFor(width, height)
    const fit = (inset: typeof base) => {
      const availableW = width - inset.left - inset.right
      const availableH = height - inset.top - inset.bottom
      return { inset, availableW, availableH, scale: Math.min(availableW / map.bounds.w, availableH / map.bounds.h) }
    }
    // Keep clear of the reserved corner by giving up width or height,
    // whichever leaves the floor larger.
    const { inset, availableW, availableH, scale } = reserveTopRight
      ? [
          fit({ ...base, right: base.right + reserveTopRight.width }),
          fit({ ...base, top: base.top + reserveTopRight.height }),
        ].reduce((a, b) => (b.scale > a.scale ? b : a))
      : fit(base)
    const originX = inset.left + (availableW - map.bounds.w * scale) / 2
    const originY = inset.top + (availableH - map.bounds.h * scale) / 2
    // y is flipped: ROS y points up, SVG y points down.
    const toX = (x: number) => originX + (x - map.bounds.x) * scale
    const toY = (y: number) => originY + (map.bounds.h - (y - map.bounds.y)) * scale
    return { scale, toX, toY }
  }, [map, width, height, compact, reserveTopRight])

  if (!map || !view) {
    return (
      <div className="absolute inset-0 bg-map-background" ref={containerRef}>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" className="block size-full">
          <Grid width={width} height={height} />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-chip bg-surface px-5 py-3.5 text-label font-semibold text-text-secondary shadow-floating">
            No map on this floor yet
          </span>
        </div>
      </div>
    )
  }

  const { scale, toX, toY } = view
  // Located heat is a blob; heat seen from the robot is a wedge (heatTrail.ts).
  const located = map.heat.filter((h) => h.kind !== 'seen')
  const seen = map.heat.filter((h) => h.kind === 'seen')

  return (
    <div
      className={`absolute inset-0 bg-map-background ${
        state === 'frozen' ? '[&>svg]:opacity-45 [&>svg]:grayscale' : ''
      }`}
      ref={containerRef}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className="block size-full"
        role="img"
        aria-label={`Floor ${map.floor} map`}
      >
        <defs>
          <pattern id="hatch" width="10" height="10" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={color.mapUnexploredBase} />
            <line x1="0" y1="0" x2="0" y2="10" stroke={color.mapUnexploredHatch} strokeWidth="4" />
          </pattern>
          {located.map((h, i) => (
            <radialGradient id={`heat-${i}`} key={i}>
              <stop offset="0%" stopColor={heatColour(h.temp)} stopOpacity="0.85" />
              <stop offset="100%" stopColor={heatColour(h.temp)} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        <Grid width={width} height={height} />

        {/* Nearest-neighbour scaling preserves occupancy cell boundaries. */}
        {raster ? (
          <image
            href={raster.url}
            x={toX(raster.bounds.x)}
            y={toY(raster.bounds.y + raster.bounds.h)}
            width={raster.bounds.w * scale}
            height={raster.bounds.h * scale}
            style={{ imageRendering: 'pixelated' }}
          />
        ) : null}

        {!raster &&
          map.explored.map((r, i) => (
            <rect
              key={`e${i}`}
              x={toX(r.x)}
              y={toY(r.y + r.h)}
              width={r.w * scale}
              height={r.h * scale}
              fill={color.mapFloor}
            />
          ))}

        {(raster ? map.unexplored.slice(0, 1) : map.unexplored).map((r, i) => (
          <g key={`u${i}`}>
            <rect
              x={toX(r.x)}
              y={toY(r.y + r.h)}
              width={r.w * scale}
              height={r.h * scale}
              fill="url(#hatch)"
              stroke={color.mapWallGuessed}
              strokeWidth={2}
              strokeDasharray="8 6"
            />
            {compact ? null : (
              <text
                className="fill-map-label text-[17px] font-semibold"
                x={toX(r.x + r.w / 2)}
                y={toY(r.y + r.h / 2)}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                Not explored
              </text>
            )}
          </g>
        ))}

        {showHeat &&
          located.map((h, i) => (
            <circle
              key={`h${i}`}
              cx={toX(h.x)}
              cy={toY(h.y)}
              r={heatRadius(h.temp) * scale}
              fill={`url(#heat-${i})`}
            />
          ))}

        {map.stairs.map((r, i) => (
          <g key={`s${i}`}>
            <rect
              x={toX(r.x)}
              y={toY(r.y + r.h)}
              width={r.w * scale}
              height={r.h * scale}
              fill={raster ? 'none' : color.mapFloor}
              stroke={color.mapWall}
              strokeWidth={2}
            />
            {Array.from({ length: 6 }, (_, k) => (
              <line
                key={k}
                x1={toX(r.x + ((k + 1) * r.w) / 7)}
                y1={toY(r.y)}
                x2={toX(r.x + ((k + 1) * r.w) / 7)}
                y2={toY(r.y + r.h)}
                stroke={color.mapWall}
                strokeWidth={1.5}
              />
            ))}
            {compact ? null : (
              <text className="fill-map-label text-[17px] font-semibold" x={toX(r.x + r.w / 2)} y={toY(r.y) + 24} textAnchor="middle">
                Stairs
              </text>
            )}
          </g>
        ))}

        <polyline
          points={map.breadcrumbs.map((p) => `${toX(p.x)},${toY(p.y)}`).join(' ')}
          fill="none"
          stroke={color.breadcrumbs}
          strokeWidth={4}
          strokeDasharray="2 10"
          strokeLinecap="round"
        />

        {/* Heat seen from the robot's path: a wedge, never a blob (no distance). */}
        {showHeat &&
          seen.map((h, i) => (
            <path
              key={`hs${i}`}
              d={wedgePath(
                toX(h.x),
                toY(h.y),
                h.bearing ?? 0,
                clamp(HEAT_TRAIL.markLengthM * scale, 22, 56),
                (HEAT_TRAIL.markHalfAngleDeg * Math.PI) / 180,
              )}
              fill={heatColour(h.temp)}
              stroke={color.mapWall}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}

        {map.guessedWalls.map((w, i) => (
          <line
            key={`g${i}`}
            x1={toX(w.x1)}
            y1={toY(w.y1)}
            x2={toX(w.x2)}
            y2={toY(w.y2)}
            stroke={color.mapWallGuessed}
            strokeWidth={6}
            strokeDasharray="14 10"
            strokeLinecap="round"
          />
        ))}

        {!raster && map.walls.map((w, i) => (
          <line
            key={`w${i}`}
            x1={toX(w.x1)}
            y1={toY(w.y1)}
            x2={toX(w.x2)}
            y2={toY(w.y2)}
            stroke={color.mapWall}
            strokeWidth={7}
            strokeLinecap="square"
          />
        ))}

        {/* People: a figure in a ring, never colour alone. Dashed once out of view. */}
        {(map.people ?? []).map((p) => (
          <g key={`p${p.id}`} opacity={p.inView ? 1 : 0.6} data-person={p.id}>
            <circle
              cx={toX(p.x)}
              cy={toY(p.y)}
              r={personRadius(scale)}
              fill={color.surface}
              stroke={color.text}
              strokeWidth={3}
              strokeDasharray={p.inView && p.located ? undefined : '5 4'}
            />
            <path d={figurePath(toX(p.x), toY(p.y), personRadius(scale))} fill={color.text} />
          </g>
        ))}

        {/* Home */}
        {home && home.floor === map.floor ? (
          <g>
            <path
              d={pinPath(toX(home.x), toY(home.y))}
              fill={color.home}
              stroke={color.surface}
              strokeWidth={2}
            />
            <path
              d={`M ${toX(home.x) - 7} ${toY(home.y) - 30} l 7 -6 l 7 6 v 9 h -14 z`}
              fill={color.onHome}
            />
          </g>
        ) : null}

        {/* Scale the marker in metres and clamp its screen size so it remains visible. */}
        {pose ? (
          <g>
            <path
              d={conePath(toX(pose.x), toY(pose.y), pose.theta, clamp(1.4 * scale, 48, 150))}
              fill={color.robot}
              opacity={0.35}
            />
            <circle
              cx={toX(pose.x)}
              cy={toY(pose.y)}
              r={clamp(0.26 * scale, 14, 30)}
              fill={color.robot}
              opacity={0.3}
            />
            <circle
              cx={toX(pose.x)}
              cy={toY(pose.y)}
              r={clamp(ROBOT_RADIUS_M * scale, 9, 20)}
              fill={color.robot}
              stroke={color.robotOutline}
              strokeWidth={2.5}
            />
            <path
              d={arrowPath(toX(pose.x), toY(pose.y), pose.theta, clamp(0.09 * scale, 5, 11))}
              fill={color.robotOutline}
            />
          </g>
        ) : null}
      </svg>

      {compact
        ? null
        : (map.people ?? []).map((p) => (
            <div
              key={p.id}
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-chip border-2 border-text bg-surface px-3 py-1 text-caption font-bold text-text"
              style={{
                left: `${(toX(p.x) / width) * 100}%`,
                top: `${((toY(p.y) + personRadius(scale) + 6) / height) * 100}%`,
              }}
            >
              {personLabel(p)}
            </div>
          ))}

      {home && home.floor === map.floor && !compact ? (
        <div
          className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-chip border-2 border-home bg-surface px-3.5 py-1.5 text-caption font-bold text-home"
          style={{ left: `${(toX(home.x) / width) * 100}%`, top: `${(toY(home.y) / height) * 100}%` }}
        >
          Home · {home.label}
        </div>
      ) : null}
    </div>
  )
}

function Grid({ width, height }: { width: number; height: number }) {
  return (
    <>
      <rect width={width} height={height} fill={color.mapBackground} />
      <g stroke={color.mapGrid} strokeWidth={1}>
        {Array.from({ length: Math.ceil(width / 40) }, (_, i) => (
          <line key={`v${i}`} x1={i * 40} y1={0} x2={i * 40} y2={height} />
        ))}
        {Array.from({ length: Math.ceil(height / 40) }, (_, i) => (
          <line key={`h${i}`} x1={0} y1={i * 40} x2={width} y2={i * 40} />
        ))}
      </g>
    </>
  )
}

/** Low to high temperature, from the placeholder scale in tokens.json. Never STOP red. */
export function heatColour(temp: number): string {
  const stops = color.heatScale
  const { low, high } = HEAT_SCALE_RANGE_C
  const t = Math.max(0, Math.min(1, (temp - low) / (high - low)))
  const i = Math.min(stops.length - 1, Math.floor(t * stops.length))
  return stops[i]
}

function heatRadius(temp: number): number {
  const { low, high } = HEAT_SCALE_RANGE_C
  const t = Math.max(0, Math.min(1, (temp - low) / (high - low)))
  return HEAT_RADIUS_M.min + t * (HEAT_RADIUS_M.max - HEAT_RADIUS_M.min)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** A wedge with its point at (cx, cy), opening towards `bearing` (map frame). */
function wedgePath(cx: number, cy: number, bearing: number, length: number, halfAngle: number): string {
  const a1 = -bearing - halfAngle
  const a2 = -bearing + halfAngle
  return `M ${cx} ${cy} L ${cx + Math.cos(a1) * length} ${cy + Math.sin(a1) * length} A ${length} ${length} 0 0 1 ${cx + Math.cos(a2) * length} ${cy + Math.sin(a2) * length} Z`
}

function conePath(cx: number, cy: number, theta: number, r: number): string {
  const spread = 0.42
  const a1 = -theta - spread
  const a2 = -theta + spread
  return `M ${cx} ${cy} L ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r} L ${cx + Math.cos(a2) * r} ${cy + Math.sin(a2) * r} Z`
}

function arrowPath(cx: number, cy: number, theta: number, r: number): string {
  const a = -theta
  const tip = [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  const left = [cx + Math.cos(a + 2.4) * r, cy + Math.sin(a + 2.4) * r]
  const right = [cx + Math.cos(a - 2.4) * r, cy + Math.sin(a - 2.4) * r]
  return `M ${tip[0]} ${tip[1]} L ${left[0]} ${left[1]} L ${right[0]} ${right[1]} Z`
}

function personRadius(scale: number): number {
  return clamp(PERSON_MARK_RADIUS_M * scale, 14, 24)
}

/** A head and shoulders, sized to sit inside the ring. */
function figurePath(cx: number, cy: number, r: number): string {
  const head = r * 0.26
  const top = cy - r * 0.5
  const w = r * 0.5
  return (
    `M ${cx - head} ${top} a ${head} ${head} 0 1 0 ${2 * head} 0 a ${head} ${head} 0 1 0 ${-2 * head} 0 Z ` +
    `M ${cx - w} ${cy + r * 0.55} v ${-r * 0.25} a ${w} ${r * 0.45} 0 0 1 ${2 * w} 0 v ${r * 0.25} Z`
  )
}

/** What the mark says: who saw them, and how long ago once they are out of view. */
export function personLabel(p: PersonMark): string {
  if (!p.inView) return `Person · seen ${age(p.seenAgo)} ago`
  const by = p.seenBy.length === 2 ? 'camera and radar' : p.seenBy[0] === 'radar' ? 'radar' : 'camera'
  const where = p.located ? '' : ' · direction not known'
  const breathing = p.breathing === null ? '' : ` · breathing ${Math.round(p.breathing)}/min`
  return `Person · ${by}${where}${breathing}`
}

function age(seconds: number): string {
  return seconds < 90 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`
}

function pinPath(x: number, y: number): string {
  return `M ${x} ${y} c -9 -13 -16 -19 -16 -28 a 16 16 0 1 1 32 0 c 0 9 -7 15 -16 28 z`
}
