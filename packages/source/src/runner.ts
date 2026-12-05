import type { RawItem, Result } from '@hotlens/util'

import { DEFAULT_CONCURRENCY } from './fetcher'
import type { FetchContext, SourceAdapter, SourceErrorCode } from './types'

export interface AdapterRunResult {
  readonly adapterId: string
  readonly outcome: Result<RawItem[], SourceErrorCode>
}

export interface RunAdaptersOptions {

  readonly concurrency?: number
}

async function runOne(
  adapter: SourceAdapter,
  ctx: FetchContext,
): Promise<Result<RawItem[], SourceErrorCode>> {
  try {
    return await adapter.fetch(ctx)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, code: 'internal', message: `适配器 ${adapter.id} 抛出异常: ${message}` }
  }
}

export async function runAdapters(
  adapters: readonly SourceAdapter[],
  ctx: FetchContext,
  options: RunAdaptersOptions = {},
): Promise<AdapterRunResult[]> {
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const collected = new Map<number, AdapterRunResult>()
  let cursor = 0

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor
      cursor += 1
      const adapter = adapters[index]
      if (adapter === undefined) return

      collected.set(index, { adapterId: adapter.id, outcome: await runOne(adapter, ctx) })
    }
  }

  const workerCount = Math.min(concurrency, Math.max(adapters.length, 1))
  await Promise.all(Array.from({ length: workerCount }, worker))

  const results: AdapterRunResult[] = []
  for (let index = 0; index < adapters.length; index += 1) {
    const result = collected.get(index)
    if (result !== undefined) results.push(result)
  }
  return results
}
