import { useEffect, useState, useSyncExternalStore } from 'react'
import { store } from './store'
import type { RobotState } from '../robot/types'

/** App state: which screen, the scan, Home, the selected floor. */
export function useScout() {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState)
}

/** The robot's own state, re-read on every message from the link. */
export function useRobot(): RobotState | null {
  return useSyncExternalStore(
    store.subscribe,
    () => store.link.getState(),
    () => store.link.getState(),
  )
}

/** A clock that ticks every second, for elapsed time and data age. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** "2:14 PM" */
export function clockTime(t: number): string {
  // en-US, not en-CA: en-CA renders "4:03 p.m.", and the screens say "4:03 PM".
  return new Date(t).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/** "0:12", "12:04" */
export function elapsed(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
