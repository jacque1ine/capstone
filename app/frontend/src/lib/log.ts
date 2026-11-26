/**
 * Test-build logging (decisions log, 2026-11-25): on only in test builds.
 * Events are timestamped and tagged with the scan ID so they line up with ros2 bag.
 * specs.md §9: log at >= 5 Hz with synchronised timestamps.
 */

export type LogEvent = {
  t: number
  iso: string
  scanId: string | null
  kind: string
  data?: Record<string, unknown>
}

/** Test builds only. Set VITE_LOGGING=off for the firefighter build. */
export const loggingEnabled =
  import.meta.env.DEV || import.meta.env.VITE_LOGGING === 'on'

let scanId: string | null = null
const buffer: LogEvent[] = []
const MAX_EVENTS = 50_000

export function setLogScanId(id: string | null): void {
  scanId = id
}

export function log(kind: string, data?: Record<string, unknown>): void {
  if (!loggingEnabled) return
  const t = performance.timeOrigin + performance.now()
  const event: LogEvent = { t, iso: new Date(t).toISOString(), scanId, kind, data }
  buffer.push(event)
  if (buffer.length > MAX_EVENTS) buffer.shift()
}

export function getLog(): readonly LogEvent[] {
  return buffer
}

/** Hand the log to the team as one JSON file after a test run. */
export function downloadLog(): void {
  const blob = new Blob([JSON.stringify(buffer, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `scout-log-${scanId ?? 'no-scan'}-${Date.now()}.json`
  a.click()
  URL.revokeObjectURL(url)
}

if (loggingEnabled && typeof window !== 'undefined') {
  // Handy in a test build: window.scoutLog() in the Safari console.
  ;(window as unknown as Record<string, unknown>).scoutLog = getLog
  ;(window as unknown as Record<string, unknown>).scoutDownloadLog = downloadLog
}
