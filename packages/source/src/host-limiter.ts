const DEFAULT_HOST_CONCURRENCY = 2

export interface HostLimiterOptions {

  readonly minIntervalMs?: number

  readonly concurrency?: number
}

export class HostLimiter {
  private readonly minIntervalMs: number
  private readonly concurrency: number
  private readonly tails = new Map<string, Promise<void>>()
  private readonly nextAt = new Map<string, number>()
  private readonly active = new Map<string, number>()
  private readonly waiters = new Map<string, (() => void)[]>()

  constructor(options: HostLimiterOptions = {}) {
    this.minIntervalMs = Math.max(0, options.minIntervalMs ?? 500)
    this.concurrency = Math.max(1, options.concurrency ?? DEFAULT_HOST_CONCURRENCY)
  }

  private async acquireSlot(host: string): Promise<void> {
    while ((this.active.get(host) ?? 0) >= this.concurrency) {
      await new Promise<void>((resolve) => {
        const list = this.waiters.get(host) ?? []
        list.push(resolve)
        this.waiters.set(host, list)
      })
    }
    this.active.set(host, (this.active.get(host) ?? 0) + 1)
  }

  private releaseSlot(host: string): void {
    this.active.set(host, Math.max(0, (this.active.get(host) ?? 1) - 1))
    const waiter = this.waiters.get(host)?.shift()
    waiter?.()
  }

  async run<T>(url: string, task: () => Promise<T>): Promise<T> {
    const parsed = URL.parse(url)
    const host = parsed === null ? url : parsed.hostname.toLowerCase()
    const tail = this.tails.get(host) ?? Promise.resolve()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    this.tails.set(host, tail.then(() => gate))
    await tail
    try {
      await this.acquireSlot(host)
      const wait = Math.max(0, (this.nextAt.get(host) ?? 0) - Date.now())
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      this.nextAt.set(host, Date.now() + this.minIntervalMs)
      return await task()
    } finally {
      this.releaseSlot(host)
      release()
    }
  }
}

export const defaultHostLimiter = new HostLimiter()
