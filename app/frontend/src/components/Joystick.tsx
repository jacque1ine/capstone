import { useCallback, useEffect, useRef, useState } from 'react'
import { DRIVE_HZ, JOYSTICK_KNOB_RATIO, JOYSTICK_SIZE } from '../config'
import { log } from '../lib/log'

/**
 * Hold-to-drive. The hard rule: send drive commands about 10 times a second
 * while held. On release the timer stops and onRelease runs once; the screen
 * uses it to send one zero-speed command so the robot stops at once.
 *
 * The robot never depends on that zero arriving. Its own watchdog stops it
 * when commands stop arriving (within 1 s; the UGV01 bridge uses 0.3 s), which
 * covers the cases a release message cannot: a dead tab, a dropped link, an
 * iPad that went to sleep mid-drive.
 *
 * Pointer capture means a thumb that slides off the pad still drives, and
 * lifting anywhere still releases.
 */
export function Joystick({
  size = JOYSTICK_SIZE,
  width,
  onCommand,
  onRelease,
  disabled = false,
}: {
  size?: number
  /** Wider than it is tall, to fit the label inside the bottom bar's height. */
  width?: number
  /** forward and turn, each -1..1. Called at about DRIVE_HZ while held. */
  onCommand: (forward: number, turn: number) => void
  onRelease: () => void
  disabled?: boolean
}) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null)
  const vector = useRef({ forward: 0, turn: 0 })
  const held = useRef(false)
  const padRef = useRef<HTMLDivElement>(null)

  const padWidth = width ?? size
  const radius = size / 2
  const knobRadius = size * JOYSTICK_KNOB_RATIO

  // The latest callback, read by the timer. Keeping it in a ref (not in the
  // timer's dependencies) matters: the screen re-renders on every robot
  // message, so a new onCommand arrives about 10 times a second. Restarting the
  // timer on each one meant it could be reset before it ever fired, and a live
  // robot publishing at 10 Hz never received a drive command.
  const onCommandRef = useRef(onCommand)
  useEffect(() => {
    onCommandRef.current = onCommand
  }, [onCommand])

  // One timer for the whole hold: exactly DRIVE_HZ, not once per pointer move.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!held.current) return
      onCommandRef.current(vector.current.forward, vector.current.turn)
    }, 1000 / DRIVE_HZ)
    return () => window.clearInterval(id)
  }, [])

  const update = useCallback(
    (clientX: number, clientY: number) => {
      const pad = padRef.current
      if (!pad) return
      const box = pad.getBoundingClientRect()
      const dx = clientX - (box.left + box.width / 2)
      const dy = clientY - (box.top + box.height / 2)
      const limit = radius - knobRadius
      const dist = Math.hypot(dx, dy)
      const k = dist > limit ? limit / dist : 1
      const x = dx * k
      const y = dy * k
      setKnob({ x, y })
      vector.current = {
        forward: clamp(-y / limit),
        turn: clamp(-x / limit),
      }
    },
    [radius, knobRadius],
  )

  const release = useCallback(() => {
    if (!held.current) return
    held.current = false
    vector.current = { forward: 0, turn: 0 }
    setKnob(null)
    log('drive.release')
    onRelease()
  }, [onRelease])

  return (
    <div
      ref={padRef}
      className={`relative flex touch-none items-center justify-center border-2 bg-surface-muted ${
        width ? 'rounded-button' : 'rounded-full'
      } ${disabled ? 'border-dashed border-disabled-border' : 'border-divider'}`}
      style={{ width: padWidth, height: size }}
      role="application"
      aria-label="Drive joystick: hold and drag to drive, let go to stop"
      onPointerDown={(e) => {
        if (disabled) return
        try {
          ;(e.target as Element).setPointerCapture(e.pointerId)
        } catch {
          // Capture can throw if the pointer is already gone. Driving still
          // works; the thumb just has to stay on the pad.
        }
        held.current = true
        log('drive.hold')
        update(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (!held.current) return
        update(e.clientX, e.clientY)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        className={`absolute inset-2 ${width ? 'rounded-chip' : 'rounded-full'} bg-surface`}
        aria-hidden
      />
      <div
        className={`relative rounded-full border-[3px] ${
          disabled ? 'border-disabled-border bg-disabled-bg' : 'border-robot-outline bg-primary'
        } ${knob ? '' : 'transition-transform duration-[40ms]'}`}
        style={{
          width: knobRadius * 2,
          height: knobRadius * 2,
          marginBottom: 14,
          transform: `translate(${knob?.x ?? 0}px, ${knob?.y ?? 0}px)`,
        }}
      />
      <span
        className={`pointer-events-none absolute bottom-2 text-caption font-bold ${
          knob ? 'text-warn' : 'text-text-secondary'
        }`}
      >
        {knob ? 'Driving' : 'Hold to drive'}
      </span>
    </div>
  )
}

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v))
}
