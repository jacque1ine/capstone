import { useCallback, useEffect, useRef, useState } from 'react'
import { DRIVE_HZ, JOYSTICK_KNOB_RATIO, JOYSTICK_SIZE } from '../config'
import { log } from '../lib/log'

/**
 * Hold-to-drive: commands about 10 times a second while held, then onRelease
 * once (the screen sends one zero). The robot's watchdog stops it if that
 * zero never arrives.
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

  // Telemetry re-renders can arrive faster than a drive tick. Keep the timer independent of the callback.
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
      // Use the full pad for steering. Small thumb offsets should still drive straight.
      const horizontal = clamp(dx / (box.width / 2 || padWidth / 2))
      const vertical = clamp(dy / (box.height / 2 || radius))
      const steering = deadZone(horizontal, 0.3)
      const forward = -deadZone(vertical, 0.16)
      const turn = -steering * Math.abs(steering)
      vector.current = { forward, turn }
      setKnob({
        x: -turn * (padWidth / 2 - knobRadius),
        y: -forward * (radius - knobRadius),
      })
    },
    [radius, knobRadius, padWidth],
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
      className={`relative flex shrink-0 touch-none items-center justify-center border-2 bg-surface-muted ${
        width ? 'rounded-button' : 'rounded-full'
      } ${disabled ? 'border-dashed border-disabled-border' : 'border-divider'}`}
      style={{ width: padWidth, height: size }}
      role="application"
      aria-label="Drive joystick: up for forward, down for reverse, left or right to turn. Release to stop."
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
      <span aria-hidden className="pointer-events-none absolute left-3 font-bold">↶</span>
      <span aria-hidden className="pointer-events-none absolute right-3 font-bold">↷</span>
      <div
        className={`relative flex items-center justify-center rounded-full border-[3px] ${
          disabled ? 'border-disabled-border bg-disabled-bg' : 'border-robot-outline bg-primary'
        } ${knob ? '' : 'transition-transform duration-[40ms]'}`}
        style={{
          width: knobRadius * 2,
          height: knobRadius * 2,
          transform: `translate(${knob?.x ?? 0}px, ${knob?.y ?? 0}px)`,
        }}
      >
        <span aria-hidden className="pointer-events-none text-center text-caption font-bold text-white">
          ↑<br />{!knob ? 'Drive' : knob.y < 0 ? 'Forward' : knob.y > 0 ? 'Reverse' : knob.x ? 'Turn' : 'Neutral'}<br />↓
        </span>
      </div>
    </div>
  )
}

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v))
}


function deadZone(value: number, threshold: number): number {
  if (Math.abs(value) <= threshold) return 0
  return Math.sign(value) * (Math.abs(value) - threshold) / (1 - threshold)
}
