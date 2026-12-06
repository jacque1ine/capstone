import { MIN_UPDATE_HZ, STALE_AFTER_MS } from '../config'

type FeedState = { status: 'connecting' | 'live' | 'lost' }

export abstract class PollingFeed<State extends FeedState> {
  readonly source: string
  private readonly listeners = new Set<() => void>()
  private timer: number | null = null
  private request: AbortController | null = null

  protected constructor(baseUrl: string, private state: State) {
    this.source = baseUrl.replace(/\/+$/, '')
  }

  getState = (): State => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  connect(): void {
    if (this.timer !== null) return
    this.timer = window.setInterval(() => void this.poll(), 1000 / MIN_UPDATE_HZ)
    void this.poll()
  }

  disconnect(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    this.request?.abort()
    this.request = null
  }

  protected abstract read(signal: AbortSignal): Promise<State>

  protected async getJson<T>(path: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(this.source + path, { signal })
    if (!response.ok) throw new Error(`${path}: ${response.status}`)
    return response.json() as Promise<T>
  }

  private async poll(): Promise<void> {
    if (this.request) return
    const request = new AbortController()
    this.request = request
    const timeout = window.setTimeout(() => request.abort(), STALE_AFTER_MS)
    try {
      const next = await this.read(request.signal)
      if (this.request === request) this.publish(next)
    } catch {
      // A failed thermal poll may still have a second HTTP request in flight.
      request.abort()
      if (this.request === request && this.state.status !== 'lost') {
        this.publish({ ...this.state, status: 'lost' })
      }
    } finally {
      window.clearTimeout(timeout)
      if (this.request === request) this.request = null
    }
  }

  private publish(state: State): void {
    this.state = state
    for (const listener of this.listeners) listener()
  }
}
