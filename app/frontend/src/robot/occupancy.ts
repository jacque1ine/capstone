import type { OccupancyGrid, Rect, Segment } from './types'
import { color } from '../styles/tokens'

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

/** Rasterise one pixel per cell. The renderer scales the image and draws moving overlays separately. */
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

/** Whether a circle at (x, y) touches an occupied cell or reaches past the grid's edge. */
export function circleHitsWall(grid: OccupancyGrid, x: number, y: number, radius: number): boolean {
  const { origin, resolution, width, height, data } = grid
  const minCol = Math.floor((x - radius - origin.x) / resolution)
  const maxCol = Math.floor((x + radius - origin.x) / resolution)
  const minRow = Math.floor((y - radius - origin.y) / resolution)
  const maxRow = Math.floor((y + radius - origin.y) / resolution)
  if (minCol < 0 || minRow < 0 || maxCol >= width || maxRow >= height) return true

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (data[row * width + col] < OCCUPIED) continue
      const left = origin.x + col * resolution
      const bottom = origin.y + row * resolution
      const dx = x - Math.min(Math.max(x, left), left + resolution)
      const dy = y - Math.min(Math.max(y, bottom), bottom + resolution)
      if (dx * dx + dy * dy < radius * radius) return true
    }
  }
  return false
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Rasterise the simulated floor geometry into ROS cell values. */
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
