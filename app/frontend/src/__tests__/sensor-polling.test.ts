import { afterEach, expect, test, vi } from 'vitest'
import { MIN_UPDATE_HZ, STALE_AFTER_MS } from '../config'
import { PiThermalFeed } from '../robot/PiThermalFeed'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('reconnecting starts fresh even if a previous pair of requests settles late', async () => {
  vi.useFakeTimers()
  const pending: { signal: AbortSignal; reply: (response: Response) => void }[] = []
  vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) =>
    new Promise<Response>((reply) => pending.push({ signal: signal!, reply })),
  )
  const feed = new PiThermalFeed('http://pi.test')
  const changed = vi.fn()
  feed.subscribe(changed)
  try {
    feed.connect()
    feed.connect()
    await vi.advanceTimersByTimeAsync(1000 / MIN_UPDATE_HZ)
    expect(pending).toHaveLength(2)

    feed.disconnect()
    expect(pending.every(({ signal }) => signal.aborted)).toBe(true)
    feed.connect()
    expect(pending).toHaveLength(4)
    for (const request of pending.slice(2)) request.reply(Response.json([]))
    await vi.advanceTimersByTimeAsync(0)
    const current = feed.getState()
    expect(current.status).toBe('live')

    for (const request of pending.slice(0, 2)) request.reply(Response.json([]))
    await vi.advanceTimersByTimeAsync(0)
    expect(feed.getState()).toBe(current)
    expect(changed).toHaveBeenCalledOnce()
  } finally {
    feed.disconnect()
  }
})

test('a stalled poll expires and the next poll can recover', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn((_url: string, { signal }: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason), { once: true })
    }),
  )
  vi.stubGlobal('fetch', fetch)
  const feed = new PiThermalFeed('http://pi.test')
  try {
    feed.connect()
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS)
    expect(feed.getState()).toMatchObject({ status: 'lost', receivedAt: null })

    vi.stubGlobal('fetch', () => Promise.resolve(Response.json([])))
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS + 1000 / MIN_UPDATE_HZ)
    expect(feed.getState().status).toBe('live')
  } finally {
    feed.disconnect()
  }
})
