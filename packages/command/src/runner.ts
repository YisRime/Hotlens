import type { Item } from '@hotlens/util'
import { err, ok, type Result } from '@hotlens/util'

import {
  findSourceAudit,
  finishRun,
  getSourceById,
  listConsecutiveFailures,
  listEnabledSources,
  listLastAttempts,
  recordRunSource,
  recordSourceAudit,
  setSourceEnabled,
  startRun,
  type HotlensDatabase,
} from '@hotlens/database'
import { planSourceBackoff, retryAfterSecondsFromMessage } from '@hotlens/core'
import {
  DEFAULT_CONCURRENCY,
  DEFAULT_RETRY_BACKOFF_MS,
  DEFAULT_RETRY_COUNT,
  DEFAULT_TIMEOUT_MS,
  mapLimited,
  sleep,
} from '@hotlens/source'
import type { RankingConfig } from '@hotlens/util'

import type { FetchContext, FetchOutcome, SourceAdapter } from '@hotlens/source'

import { persistRound } from './store'

export type RunTrigger = 'cron' | 'manual' | 'cli'

export type SourceRunStatus = 'ok' | 'empty' | 'blocked' | 'error' | 'skipped'

export interface SourceRunRecord {
  readonly sourceId: string
  readonly status: SourceRunStatus
  readonly itemCount: number
  readonly ms: number
  readonly message?: string

  readonly errorCode: string | null
  readonly attempts: number
}

export interface RunSummary {
  readonly runId: number
  readonly status: 'ok' | 'partial' | 'failed'
  readonly itemCount: number
  readonly topicCount: number
  readonly startedAt: number
  readonly finishedAt: number
  readonly sources: readonly SourceRunRecord[]

  readonly stored: {
    readonly itemsInserted: number
    readonly itemsUpdated: number
    readonly topicsWritten: number

    readonly topicsMuted: number
    readonly topicsFaded: number
  }
}

export interface RunOnceOptions {
  readonly trigger?: RunTrigger

  readonly concurrency?: number

  readonly now?: number

  readonly retryBackoffMs?: number

  readonly ranking?: RankingConfig

  readonly onlySourceIds?: readonly string[]
}

export type RunErrorCode = 'no_adapters' | 'db_error'

const RETRYABLE_CODES: readonly string[] = ['http_error']

function toRunStatus(code: string): SourceRunStatus {
  switch (code) {
    case 'blocked':
      return 'blocked'
    case 'empty':
      return 'empty'
    default:
      return 'error'
  }
}

function numberConfig(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function parseSourceConfig(raw: string | undefined): Record<string, unknown> {
  if (raw === undefined || raw === '') return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return {}
  } catch {
    return {}
  }
}

function selectDueSources(
  database: HotlensDatabase,
  now: number,
  only?: readonly string[],
) {
  const enabled = listEnabledSources(database)
  if (only !== undefined && only.length > 0) {
    const wanted = new Set(only)
    return enabled.filter((source) => wanted.has(source.id))
  }

  const lastAttempts = listLastAttempts(database)
  const consecutiveFailures = listConsecutiveFailures(database)
  return enabled.filter((source) => {
    const last = lastAttempts.get(source.id)
    if (last === undefined) return true
    const errorCode = last.errorCode ?? (last.status === 'empty' ? 'empty' : null)
    const backoff = planSourceBackoff({
      intervalMinutes: source.intervalMin,
      consecutiveFailures: consecutiveFailures[source.id] ?? 0,
      errorCode,
      retryAfterSeconds: retryAfterSecondsFromMessage(last.message),
      jitterSeed: source.id,
    })
    return now - last.at >= backoff.delaySeconds
  })
}

async function runSource(
  adapter: SourceAdapter,
  database: HotlensDatabase,
  now: number,
  retryBackoffMs: number,
): Promise<{ record: SourceRunRecord; items: Item[] }> {
  const startedAt = Date.now()
  const source = getSourceById(database, adapter.id)
  const config = parseSourceConfig(source?.config)
  const timeoutMs = numberConfig(config, 'timeout_ms', DEFAULT_TIMEOUT_MS)

  const retryTimeout = config.retry_timeout === true

  const ctx: FetchContext = {
    sourceId: adapter.id,
    url: source?.url ?? '',
    config,
    userAgent: 'HotLens/0.1.0 (+https://github.com/hotlens/hotlens)',
    timeoutMs,
    now,
  }

  const attemptFetch = async (): Promise<FetchOutcome> => {
    try {
      return await adapter.fetch(ctx)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { ok: false, code: 'internal', message: '适配器 ' + adapter.id + ' 抛出异常: ' + message }
    }
  }

  let attempts = 1
  let outcome = await attemptFetch()

  const shouldRetry = (result: FetchOutcome): boolean => {
    if (result.ok) return false
    if (RETRYABLE_CODES.includes(result.code)) return true
    return retryTimeout && result.code === 'timeout'
  }

  while (shouldRetry(outcome) && attempts <= DEFAULT_RETRY_COUNT) {
    await sleep(retryBackoffMs)
    attempts += 1
    outcome = await attemptFetch()
  }

  const items: Item[] = []
  if (outcome.ok) {
    for (const raw of outcome.data) {
      items.push(adapter.normalize(raw, { now, userAgent: ctx.userAgent }))
    }
  }

  const status: SourceRunStatus = outcome.ok
    ? items.length === 0
      ? 'empty'
      : 'ok'
    : toRunStatus(outcome.code)

  return {
    record: {
      sourceId: adapter.id,
      status,
      itemCount: items.length,
      ms: Date.now() - startedAt,
      message: outcome.ok ? undefined : outcome.message,
      errorCode: outcome.ok ? null : outcome.code,
      attempts,
    },
    items,
  }
}

export async function runOnce(
  database: HotlensDatabase,
  adapters: readonly SourceAdapter[],
  options: RunOnceOptions = {},
): Promise<Result<RunSummary, RunErrorCode>> {
  if (adapters.length === 0) {
    return err('no_adapters', '没有可用的源适配器')
  }

  const now = options.now ?? Math.floor(Date.now() / 1000)
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const trigger = options.trigger ?? 'cli'
  const retryBackoffMs = options.retryBackoffMs ?? DEFAULT_RETRY_BACKOFF_MS

  const only = options.onlySourceIds
  if (only !== undefined && only.length > 0) {

    const known = new Set(adapters.map((adapter) => adapter.id))
    const unknown = only.filter((id) => !known.has(id))
    if (unknown.length > 0) {
      return err('no_adapters', '这些源没有适配器: ' + unknown.join(', '))
    }
    const declared = new Set(listEnabledSources(database).map((source) => source.id))
    const disabled = only.filter((id) => known.has(id) && !declared.has(id))
    if (disabled.length > 0) {
      return err('no_adapters', '这些源未启用或不存在: ' + disabled.join(', '))
    }
  }

  const due = selectDueSources(database, now, only)
  const adapterById = new Map(adapters.map((adapter) => [adapter.id, adapter]))

  let runId: number
  try {
    runId = startRun(database, trigger, now)
  } catch (error) {
    return err('db_error', error instanceof Error ? error.message : String(error))
  }

  const records: SourceRunRecord[] = []
  const items: Item[] = []
  const plan = due.map((source) => adapterById.get(source.id))

  await mapLimited(plan, concurrency, async (adapter) => {
    if (adapter === undefined) return

    const { record, items: sourceItems } = await runSource(adapter, database, now, retryBackoffMs)
    records.push(record)
    items.push(...sourceItems)

    recordRunSource(database, {
      runId,
      sourceId: record.sourceId,
      status: record.status,
      itemCount: record.itemCount,
      ms: record.ms,
      message: record.message,
      errorCode: record.errorCode,
      fetchedAt: now,
    })

    if (record.status !== 'ok' && record.status !== 'empty' && record.status !== 'skipped') {
      const failures = listConsecutiveFailures(database)[record.sourceId] ?? 0
      if (failures >= 5 && findSourceAudit(database, record.sourceId, 'auto_enabled') !== null) {
        const source = getSourceById(database, record.sourceId)
        setSourceEnabled(database, record.sourceId, false)
        recordSourceAudit(database, {
          sourceId: record.sourceId,
          feedUrl: source?.url ?? '',
          action: 'auto_disabled',
          reason: '连续失败 ' + String(failures) + ' 次（' + String(record.errorCode) + '）',
          at: now,
        })
      }
    }
  })

  for (const source of due) {
    if (!adapterById.has(source.id)) {
      records.push({
        sourceId: source.id,
        status: 'skipped',
        itemCount: 0,
        ms: 0,
        errorCode: null,
        attempts: 0,
      })
      recordRunSource(database, {
        runId,
        sourceId: source.id,
        status: 'skipped',
        itemCount: 0,
        errorCode: null,
        fetchedAt: now,
      })
    }
  }

  const finishedAt = options.now ?? Math.floor(Date.now() / 1000)
  const succeeded = records.filter((record) => record.status === 'ok').length

  const status: RunSummary['status'] =
    records.length === 0 || succeeded === records.length
      ? 'ok'
      : succeeded === 0
        ? 'failed'
        : 'partial'

  const stored = persistRound(database, items, { ranking: options.ranking, now })

  finishRun(database, runId, {
    finishedAt,
    status,
    itemCount: stored.itemsTotal,
    topicCount: stored.topicsWritten,
  })

  return ok({
    runId,
    status,
    itemCount: stored.itemsTotal,
    topicCount: stored.topicsWritten,
    startedAt: now,
    finishedAt,
    sources: records,
    stored: {
      itemsInserted: stored.itemsInserted,
      itemsUpdated: stored.itemsUpdated,
      topicsWritten: stored.topicsWritten,
      topicsMuted: stored.topicsMuted,
      topicsFaded: stored.topicsFaded,
    },
  })
}

