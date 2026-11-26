import type { OccupancyGrid, Rect, Segment } from './types'
import { color } from '../styles/tokens'

/**
 * Turning a ROS OccupancyGrid into something a screen can draw.
 *
 * The grid is 160,000-odd bytes for a house. Rendering it as shapes would mean
 * one element per cell, so instead it is painted once into a canvas — one
 * image, redrawn only when a new grid arrives — and everything that moves (the
 * robot, Home, breadcrumbs) stays as vector overlays on top of it.
 */

/** Cells at or above this are drawn as wall; ROS convention is 65. */
const OCCUPIED = 65
/** Cells at or below this are drawn as clear floor. */
const FREE = 25

/** Where the grid sits in the world, in metres. */
export function gridBounds(grid: OccupancyGrid): Rect {
  return {
    x: grid.origin.x,
    y: grid.origin.y,
    w: grid.width * grid.resolution,
    h: grid.height * grid.resolution,
  }
}

/**
 * Paints the grid into a PNG data URL.
 *
 * One pixel per cell: the image is then scaled to the screen, which keeps this
 * cheap however big the map area is on screen. Drawn with
 * `image-rendering: pixelated` so a cell stays a cell instead of being blurred
 * into a smear that looks more certain than the data is.
 */
export function rasterise(grid: OccupancyGrid): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = grid.width
  canvas.height = grid.height
  const context = canvas.getContext('2d')
  if (!context) return null

  const image = context.createImageData(grid.width, grid.height)
  const unknown = rgb(color.mapUnexploredBase)
  const floor = rgb(color.mapFloor)
  const wall = rgb(color.mapWall)
  const uncertain = rgb(color.mapWallGuessed)

  for (let i = 0; i < grid.data.length; i++) {
    const cell = grid.data[i]
    const paint = cell < 0 ? unknown : cell <= FREE ? floor : cell >= OCCUPIED ? wall : uncertain

    // ROS row 0 is the bottom row; a canvas row 0 is the top one.
    const col = i % grid.width
    const row = Math.floor(i / grid.width)
    const target = ((grid.height - 1 - row) * grid.width + col) * 4

    image.data[target] = paint[0]
    image.data[target + 1] = paint[1]
    image.data[target + 2] = paint[2]
    image.data[target + 3] = 255
  }

  context.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * Builds a grid from walls and floor areas, the way SLAM would see them.
 *
 * This is for the fake robot: it means the app draws the same thing it will
 * draw with a real robot attached — an actual occupancy grid — rather than a
 * tidy vector drawing that would hide every problem the real one has.
 */
export function gridFromShapes({
  bounds,
  explored,
  walls,
  resolution = 0.05,
  wallThickness = 0.12,
}: {
  bounds: Rect
  explored: Rect[]
  walls: Segment[]
  resolution?: number
  wallThickness?: number
}): OccupancyGrid {
  const width = Math.ceil(bounds.w / resolution)
  const height = Math.ceil(bounds.h / resolution)
  const data = new Int8Array(width * height).fill(-1)

  const index = (col: number, row: number) => row * width + col
  const toCol = (x: number) => Math.floor((x - bounds.x) / resolution)
  const toRow = (y: number) => Math.floor((y - bounds.y) / resolution)

  // Explored floor first: everything the robot has seen and found clear.
  for (const area of explored) {
    for (let row = Math.max(0, toRow(area.y)); row < Math.min(height, toRow(area.y + area.h)); row++) {
      for (let col = Math.max(0, toCol(area.x)); col < Math.min(width, toCol(area.x + area.w)); col++) {
        data[index(col, row)] = 0
      }
    }
  }

  // Then the walls, stamped over it with a real thickness, as a LiDAR return
  // is a few cells wide rather than a mathematical line.
  const half = Math.max(1, Math.round(wallThickness / resolution / 2))
  for (const wall of walls) {
    const steps = Math.ceil(Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) / (resolution / 2))
    for (let step = 0; step <= steps; step++) {
      const t = steps === 0 ? 0 : step / steps
      const col = toCol(wall.x1 + (wall.x2 - wall.x1) * t)
      const row = toRow(wall.y1 + (wall.y2 - wall.y1) * t)
      for (let dy = -half; dy <= half; dy++) {
        for (let dx = -half; dx <= half; dx++) {
          const c = col + dx
          const r = row + dy
          if (c >= 0 && c < width && r >= 0 && r < height) data[index(c, r)] = 100
        }
      }
    }
  }

  return { width, height, resolution, origin: { x: bounds.x, y: bounds.y }, data }
}
