export interface SourceRunSample {
  readonly status: string
  readonly itemCount: number
  readonly fetchedAt: number
}

export type SourceHealth = 'healthy' | 'degraded' | 'blocked' | 'stale'

export interface SourceHealthReport {
  readonly sourceId: string
  readonly health: SourceHealth

  readonly detail: string

  readonly suggestion: string
}

const SECONDS_PER_MINUTE = 60

const STALE_MULTIPLIER = 3

const BLOCKED_STREAK = 3

const VOLATILITY_LIMIT = 0.5

const SUGGESTIONS: Record<SourceHealth, string> = {
  healthy: '无需处理',
  degraded: '检查选择器 / 页面结构是否变更',
  blocked: '降频或禁用，别硬刚',
  stale: '源可能已下线，考虑关闭',
}

function lastSuccessAt(samples: readonly SourceRunSample[]): number | undefined {
  let latest: number | undefined
  for (const sample of samples) {
    if (sample.status === 'ok' && (latest === undefined || sample.fetchedAt > latest)) {
      latest = sample.fetchedAt
    }
  }
  return latest
}

function failureStreak(samples: readonly SourceRunSample[]): number {
  const ordered = [...samples].sort((a, b) => b.fetchedAt - a.fetchedAt)
  let streak = 0
  for (const sample of ordered) {
    if (sample.status === 'ok') break
    streak += 1
  }
  return streak
}

function itemVolatility(samples: readonly SourceRunSample[]): number | undefined {
  const okCounts = samples
    .filter((sample) => sample.status === 'ok')
    .sort((a, b) => a.fetchedAt - b.fetchedAt)
    .map((sample) => sample.itemCount)

  const previous = okCounts[okCounts.length - 2]
  const latest = okCounts[okCounts.length - 1]
  if (previous === undefined || latest === undefined || previous === 0) return undefined
  return Math.abs(latest - previous) / previous
}

export function assessSourceHealth(
  sourceId: string,
  samples: readonly SourceRunSample[],
  now: number,
  intervalMin: number,
): SourceHealthReport {
  const intervalSeconds = Math.max(1, intervalMin) * SECONDS_PER_MINUTE
  const last = lastSuccessAt(samples)

  if (last === undefined) {
    return {
      sourceId,
      health: 'stale',
      detail: '从来没有成功抓到过',
      suggestion: SUGGESTIONS.stale,
    }
  }

  const silentFor = now - last
  if (silentFor > STALE_MULTIPLIER * intervalSeconds) {
    return {
      sourceId,
      health: 'stale',
      detail: '已 ' + String(Math.round(silentFor / SECONDS_PER_MINUTE)) + ' 分钟没有成功抓取',
      suggestion: SUGGESTIONS.stale,
    }
  }

  const streak = failureStreak(samples)
  if (streak >= BLOCKED_STREAK) {
    return {
      sourceId,
      health: 'blocked',
      detail: '连续 ' + String(streak) + ' 轮失败',
      suggestion: SUGGESTIONS.blocked,
    }
  }

  const hasBlocked = samples.some((sample) => sample.status === 'blocked')
  if (hasBlocked && streak >= 1) {
    return {
      sourceId,
      health: 'blocked',
      detail: '最近一轮被拒（HTTP 403/429）',
      suggestion: SUGGESTIONS.blocked,
    }
  }

  if (streak >= 1) {
    return {
      sourceId,
      health: 'degraded',
      detail: '连续 ' + String(streak) + ' 轮没有产出',
      suggestion: SUGGESTIONS.degraded,
    }
  }

  const volatility = itemVolatility(samples)
  if (volatility !== undefined && volatility > VOLATILITY_LIMIT) {
    return {
      sourceId,
      health: 'degraded',
      detail: '条目数波动 ' + Math.round(volatility * 100) + '%',
      suggestion: SUGGESTIONS.degraded,
    }
  }

  return {
    sourceId,
    health: 'healthy',
    detail: '最近 ' + String(Math.round(silentFor / SECONDS_PER_MINUTE)) + ' 分钟前刚成功过',
    suggestion: SUGGESTIONS.healthy,
  }
}

export function assessSourcesHealth(
  reports: readonly { sourceId: string; samples: readonly SourceRunSample[]; intervalMin: number }[],
  now: number,
): SourceHealthReport[] {
  const order: Record<SourceHealth, number> = { stale: 0, blocked: 1, degraded: 2, healthy: 3 }

  return reports
    .map((report) => assessSourceHealth(report.sourceId, report.samples, now, report.intervalMin))
    .sort((a, b) => order[a.health] - order[b.health] || a.sourceId.localeCompare(b.sourceId))
}
