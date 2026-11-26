import { useCallback, useEffect, useRef, useState } from 'react'
import { log } from '../lib/log'
import { END_SCAN_HOLD_MS } from '../config'

/**
 * Press and hold, with a ring that fills. Used for END SCAN, which clears the
 * map and cannot be undone, so it must not be possible to hit by accident.
 * Still one action, so the tap budget holds (1 press-and-hold).
 *
 * Letting go early cancels and the ring empties: nothing happens silently.
 */
/**
 * Capturing can throw if the pointer is already gone, e.g. a touch that ended
 * between the event and the handler. The hold must still start: losing the
 * capture only means the finger has to stay on the button.
 */
function capturePointer(element: Element, pointerId: number): void {
  try {
    element.setPointerCapture?.(pointerId)
  } catch {
    // no capture: the hold still works, it just does not follow the finger off
  }
}

export function HoldToConfirm({
  label,
  holdMs = END_SCAN_HOLD_MS,
  onConfirm,
  id,
}: {
  label: string
  holdMs?: number
  onConfirm: () => void
  id?: string
}) {
  const [progress, setProgress] = useState(0)
  const startedAt = useRef<number | null>(null)
  const frame = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    startedAt.current = null
    setProgress(0)
  }, [])

  useEffect(() => stop, [stop])

  const tick = useCallback(() => {
    if (startedAt.current === null) return
    const p = Math.min(1, (performance.now() - startedAt.current) / holdMs)
    setProgress(p)
    if (p >= 1) {
      log('hold.confirm', { control: id ?? label })
      stop()
      onConfirm()
      return
    }
    frame.current = requestAnimationFrame(tick)
  }, [holdMs, id, label, onConfirm, stop])

  const begin = () => {
    startedAt.current = performance.now()
    log('hold.start', { control: id ?? label })
    frame.current = requestAnimationFrame(tick)
  }

  const cancel = () => {
    if (startedAt.current !== null) log('hold.cancel', { control: id ?? label })
    stop()
  }

  const r = 22
  const circumference = 2 * Math.PI * r

  return (
    <button
      type="button"
      className={`inline-flex min-h-target touch-none items-center gap-2.5 whitespace-nowrap rounded-button border-2 px-4 text-left ${
        progress > 0 ? 'border-warn bg-follow-bg' : 'border-divider bg-surface-muted'
      }`}
      aria-label={`${label}. Press and hold.`}
      onPointerDown={(e) => {
        capturePointer(e.target as Element, e.pointerId)
        begin()
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
    >
      <span className="flex shrink-0" aria-hidden>
        <svg width="52" height="52" viewBox="0 0 52 52">
          <circle cx="26" cy="26" r={r} fill="none" stroke="var(--color-divider)" strokeWidth={5} />
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke="var(--color-warn)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            transform="rotate(-90 26 26)"
          />
        </svg>
      </span>
      <span className="flex flex-col gap-px">
        <span className="text-label font-bold tracking-[0.02em]">{label}</span>
        <span className={`text-caption font-semibold ${progress > 0 ? 'text-warn' : 'text-text-secondary'}`}>
          {progress > 0 ? 'Keep holding…' : 'Hold 1.5 s'}
        </span>
      </span>
    </button>
  )
}
