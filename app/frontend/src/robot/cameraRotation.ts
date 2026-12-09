import { CAMERA_ROTATION_DEG, THERMAL_HFOV_DEG, THERMAL_VFOV_DEG, type CameraRotation } from '../config'

/** A point in the camera's own picture, as fractions, where it shows on screen once turned upright. */
export function upright(
  point: { x: number; y: number },
  rotation: CameraRotation = CAMERA_ROTATION_DEG,
): { x: number; y: number } {
  const { x, y } = point
  if (rotation === 90) return { x: 1 - y, y: x }
  if (rotation === 180) return { x: 1 - x, y: 1 - y }
  if (rotation === 270) return { x: y, y: 1 - x }
  return { x, y }
}

/** Whether the upright picture is taller than it is wide. */
export function sideways(rotation: CameraRotation = CAMERA_ROTATION_DEG): boolean {
  return rotation === 90 || rotation === 270
}

/** The camera's field of view across the upright picture, degrees. */
export function uprightHfovDeg(rotation: CameraRotation = CAMERA_ROTATION_DEG): number {
  return sideways(rotation) ? THERMAL_VFOV_DEG : THERMAL_HFOV_DEG
}
