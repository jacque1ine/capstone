import { describe, expect, test } from 'vitest'
import { sideways, upright, uprightHfovDeg } from '../robot/cameraRotation'
import { THERMAL_HFOV_DEG, THERMAL_VFOV_DEG } from '../config'

describe('camera rotation', () => {
  test('the camera top-right corner is where each turn puts it', () => {
    const topRight = { x: 1, y: 0 }
    expect(upright(topRight, 0)).toEqual({ x: 1, y: 0 })
    expect(upright(topRight, 90)).toEqual({ x: 1, y: 1 })
    expect(upright(topRight, 180)).toEqual({ x: 0, y: 1 })
    expect(upright(topRight, 270)).toEqual({ x: 0, y: 0 })
  })

  test('a quarter turn swaps the fields of view', () => {
    expect(sideways(90)).toBe(true)
    expect(sideways(180)).toBe(false)
    expect(uprightHfovDeg(270)).toBe(THERMAL_VFOV_DEG)
    expect(uprightHfovDeg(0)).toBe(THERMAL_HFOV_DEG)
  })
})
