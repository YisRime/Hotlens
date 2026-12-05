import { assessSourcesHealth, classifySourceFailure, type SourceHealth } from '@hotlens/core'
import {
  getLatestDigestStartedAt,
  listConsecutiveFailures,
  listSources,
  listLastFailureDetails,
  listSourceRunHistory,
  listSourceStats,
} from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const HISTORY_LIMIT = 10

export const dynamic = 'force-static'

export function GET(): Response {
  const database = getDatabase()
  const stats = listSourceStats(database)
  const history = listSourceRunHistory(database, HISTORY_LIMIT)
  const lastFailures = listLastFailureDetails(database)

  const consecutiveFailures = new Map(Object.entries(listConsecutiveFailures(database)))

  const now = stats.reduce((latest, stat) => Math.max(latest, stat.lastOkAt ?? 0), 0)

  const reports = assessSourcesHealth(
    stats.map((stat) => ({
      sourceId: stat.sourceId,
      samples: history.get(stat.sourceId) ?? [],
      intervalMin: stat.intervalMin,
    })),
    now,
  )
  const reportById = new Map(reports.map((report) => [report.sourceId, report]))

  const counts: Record<SourceHealth, number> = { healthy: 0, degraded: 0, blocked: 0, stale: 0 }

  const metaById = new Map(listSources(database).map((source) => [source.id, source] as const))

  const sources = stats.map((stat) => {
    const health = reportById.get(stat.sourceId)?.health ?? 'stale'
    counts[health] += 1
    const meta = metaById.get(stat.sourceId)
    const failure = lastFailures.get(stat.sourceId)
    const latestRun = history.get(stat.sourceId)?.[0]
    const failureClass = failure === undefined ? null : classifySourceFailure(failure.code, failure.message)
    return {
      sourceId: stat.sourceId,
      name: meta?.name ?? stat.sourceId,
      category: meta?.category ?? null,
      enabled: meta?.enabled ?? false,
      health,
      intervalMin: stat.intervalMin,
      lastOkAt: stat.lastOkAt ?? null,
      consecutiveFailures: consecutiveFailures.get(stat.sourceId) ?? 0,
      lastError: failure?.message ?? null,
      lastErrorCode: failure?.code ?? null,
      lastErrorCategory: failureClass?.category ?? null,
      lastErrorLabel: failureClass?.label ?? null,
      lastRun: latestRun === undefined ? null : {
        status: latestRun.status,
        itemCount: latestRun.itemCount,
        fetchedAt: latestRun.fetchedAt,
        noUpdate:
          (latestRun.status === 'ok' || latestRun.status === 'empty') &&
          now - latestRun.fetchedAt > stat.intervalMin * 60 * 2,
      },
    }
  })

  const latestDigestAt = getLatestDigestStartedAt(database)
  const digest =
    latestDigestAt === null
      ? { lastStartedAt: null, ageHours: null }
      : {
          lastStartedAt: latestDigestAt,
          ageHours: Math.round(((now - latestDigestAt) / 3600) * 10) / 10,
        }

  return Response.json({ generatedAt: now, counts, sources, digest })
}
