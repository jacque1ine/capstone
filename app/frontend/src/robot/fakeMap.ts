import type { FloorId, FloorMapData, OccupancyGrid, Segment } from './types'
import { gridFromShapes } from './occupancy'

/**
 * Made-up map data so the whole interface can be built and judged without a robot
 * (dev-plan Phase 2). Shaped like a small detached house: 12 m x 8 m.
 * Replace with a recorded ros2 bag as soon as one exists.
 */

function rectWalls(x: number, y: number, w: number, h: number): Segment[] {
  return [
    { x1: x, y1: y, x2: x + w, y2: y },
    { x1: x + w, y1: y, x2: x + w, y2: y + h },
    { x1: x + w, y1: y + h, x2: x, y2: y + h },
    { x1: x, y1: y + h, x2: x, y2: y },
  ]
}

const floor1: FloorMapData = {
  floor: '1',
  bounds: { x: 0, y: 0, w: 12, h: 8 },
  explored: [
    { x: 0, y: 2.6, w: 12, h: 5.4 },
    { x: 0, y: 0, w: 7, h: 2.8 },
  ],
  walls: [
    ...rectWalls(0, 0, 12, 8),
    // Upper floor plan: two rooms off a hall
    { x1: 4.2, y1: 4.1, x2: 4.2, y2: 8 },
    { x1: 0, y1: 4.1, x2: 2.1, y2: 4.1 },
    { x1: 3.0, y1: 4.1, x2: 5.6, y2: 4.1 },
    { x1: 6.6, y1: 4.1, x2: 7.0, y2: 4.1 },
    { x1: 4.2, y1: 4.1, x2: 4.2, y2: 6.0 },
    { x1: 7.0, y1: 0, x2: 7.0, y2: 4.1 },
  ],
  guessedWalls: [
    { x1: 7.0, y1: 0, x2: 12, y2: 0 },
    { x1: 12, y1: 0, x2: 12, y2: 2.6 },
  ],
  unexplored: [{ x: 7.0, y: 0, w: 5, h: 2.8 }],
  stairs: [{ x: 8.6, y: 5.0, w: 2.2, h: 2.2 }],
  breadcrumbs: [
    { x: 3.1, y: 0.6 },
    { x: 3.0, y: 1.6 },
    { x: 2.9, y: 2.7 },
    { x: 3.2, y: 3.6 },
    { x: 3.4, y: 4.4 },
    { x: 3.6, y: 5.0 },
    { x: 4.6, y: 5.3 },
    { x: 5.6, y: 5.5 },
    { x: 6.4, y: 5.4 },
    { x: 7.1, y: 5.2 },
  ],
  heat: [
    { x: 9.2, y: 6.4, temp: 118 },
    { x: 8.7, y: 6.0, temp: 86 },
    { x: 9.7, y: 6.8, temp: 64 },
    { x: 5.4, y: 2.0, temp: 41 },
  ],
  coverage: 'partial',
}

const floor2: FloorMapData = {
  floor: '2',
  bounds: { x: 0, y: 0, w: 12, h: 8 },
  explored: [{ x: 0, y: 3.4, w: 7.4, h: 4.6 }],
  walls: [
    ...rectWalls(0, 0, 12, 8),
    { x1: 7.4, y1: 3.4, x2: 7.4, y2: 4.4 },
    { x1: 7.4, y1: 5.4, x2: 7.4, y2: 8 },
    { x1: 0, y1: 3.4, x2: 7.4, y2: 3.4 },
  ],
  guessedWalls: [{ x1: 7.4, y1: 3.4, x2: 12, y2: 3.4 }],
  unexplored: [
    { x: 7.4, y: 3.4, w: 4.6, h: 4.6 },
    { x: 0, y: 0, w: 12, h: 3.4 },
  ],
  stairs: [{ x: 8.6, y: 5.0, w: 2.2, h: 2.2 }],
  breadcrumbs: [
    { x: 1.2, y: 6.4 },
    { x: 2.6, y: 6.2 },
    { x: 4.0, y: 5.8 },
    { x: 5.2, y: 5.2 },
  ],
  heat: [{ x: 6.8, y: 4.2, temp: 52 }],
  coverage: 'partial',
}

/**
 * The fake floors carry a real occupancy grid, built from their shapes at the
 * 0.05 m/cell in specs.md 2. The app then draws the same thing it will draw
 * with a robot attached, rather than a tidy vector picture that would hide
 * every problem the real grid has.
 */
function withGrid(map: FloorMapData): FloorMapData {
  return {
    ...map,
    occupancy: gridFromShapes({
      bounds: map.bounds,
      explored: map.explored,
      walls: [...map.walls, ...map.stairs.flatMap(stairsOutline)],
    }),
  }
}

function stairsOutline(r: { x: number; y: number; w: number; h: number }): Segment[] {
  return [
    { x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y },
    { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h },
    { x1: r.x + r.w, y1: r.y + r.h, x2: r.x, y2: r.y + r.h },
    { x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y },
  ]
}

export const fakeFloors: FloorId[] = ['B', '1', '2']

const grids = new Map<FloorId, FloorMapData>()

export function fakeMapFor(floor: FloorId): FloorMapData | null {
  if (floor !== '1' && floor !== '2') return null // basement not visited
  const cached = grids.get(floor)
  if (cached) return cached
  const map = withGrid(floor === '1' ? floor1 : floor2)
  grids.set(floor, map)
  return map
}

const solids = new Map<FloorId, OccupancyGrid>()

/**
 * The house as the simulated robot bumps into it: the walls it has seen, the
 * ones SLAM is guessing at and the stairs, at the same resolution and wall
 * thickness as the drawn grid so the robot stops where the wall is drawn.
 */
export function fakeWallsFor(floor: FloorId): OccupancyGrid | null {
  const cached = solids.get(floor)
  if (cached) return cached
  const map = fakeMapFor(floor)
  if (!map) return null
  const grid = gridFromShapes({
    bounds: map.bounds,
    explored: [],
    walls: [...map.walls, ...map.guessedWalls, ...map.stairs.flatMap(stairsOutline)],
  })
  solids.set(floor, grid)
  return grid
}

/** An empty floor the robot has just been carried to. */
export function emptyMapFor(floor: FloorId): FloorMapData {
  return {
    floor,
    bounds: { x: 0, y: 0, w: 12, h: 8 },
    explored: [],
    walls: [],
    guessedWalls: [],
    unexplored: [],
    stairs: [],
    breadcrumbs: [],
    heat: [],
    coverage: 'none',
  }
}
