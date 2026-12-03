import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Joystick } from '../components/Joystick'
import { DRIVE_HZ } from '../config'

/**
 * Hold-to-drive (CLAUDE.md): commands about ten times a second while held,
 * onRelease exactly once when let go, then nothing more. The robot's watchdog
 * still has to stop it on its own; this only checks the app side.
 */
describe('joystick', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  test('drives while held, releases once, then sends nothing', () => {
    vi.useFakeTimers()
    const onCommand = vi.fn()
    const onRelease = vi.fn()
    render(<Joystick onCommand={onCommand} onRelease={onRelease} />)
    const pad = screen.getByRole('application')

    fireEvent.pointerDown(pad, { pointerId: 1, clientX: 0, clientY: 0 })
    vi.advanceTimersByTime(1000)
    const whileHeld = onCommand.mock.calls.length
    expect(whileHeld).toBeGreaterThanOrEqual(DRIVE_HZ - 1)
    expect(whileHeld).toBeLessThanOrEqual(DRIVE_HZ + 1)

    fireEvent.pointerUp(pad, { pointerId: 1 })
    expect(onRelease).toHaveBeenCalledOnce()

    vi.advanceTimersByTime(1000)
    expect(onCommand).toHaveBeenCalledTimes(whileHeld)
    expect(onRelease).toHaveBeenCalledOnce()
  })

  test('a disabled joystick sends nothing', () => {
    vi.useFakeTimers()
    const onCommand = vi.fn()
    render(<Joystick disabled onCommand={onCommand} onRelease={() => undefined} />)

    fireEvent.pointerDown(screen.getByRole('application'), { pointerId: 1 })
    vi.advanceTimersByTime(1000)

    expect(onCommand).not.toHaveBeenCalled()
  })
})
