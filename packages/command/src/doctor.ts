import type { SourceHealthReport } from '@hotlens/core'
import { assessSourcesHealth, classifySourceFailure } from '@hotlens/core'

import {
  checkIntegrity,
  getLatestDigestStartedAt,
  listSourceRunHistory,
  listSources,
  type HotlensDatabase,
  type IntegrityIssue,
  type LastFailure,
} from '@hotlens/database'

const HISTORY_LIMIT = 10

export function runIntegrityCheck(database: HotlensDatabase): IntegrityIssue[] {
  return checkIntegrity(database)
}

const ICONS: Record<SourceHealthReport['health'], string> = {
  healthy: '✓',
  degraded: '!',
  blocked: '×',
  stale: '?',
}

export function runDoctor(database: HotlensDatabase, now: number): SourceHealthReport[] {
  const history = listSourceRunHistory(database, HISTORY_LIMIT)
  const sources = listSources(database)

  const reports = assessSourcesHealth(
    sources.map((source) => ({
      sourceId: source.id,
      samples: history.get(source.id) ?? [],
      intervalMin: source.intervalMin,
    })),
    now,
  )

  return reports
}

export function assessDigestFreshness(
  database: HotlensDatabase,
  options: { now: number; maxAgeHours: number },
): { stale: boolean; message: string } {
  const latest = getLatestDigestStartedAt(database)
  if (latest === null) {
    return { stale: true, message: '还没有生成过日报（跑一次 hotlens digest）' }
  }
  const hours = (options.now - latest) / 3600

  if (!Number.isFinite(options.maxAgeHours)) {
    return { stale: false, message: '日报: 最近一份在 ' + hours.toFixed(1) + ' 小时前' }
  }
  if (hours > options.maxAgeHours) {
    return {
      stale: true,
      message: '日报过期: 最近一份在 ' + hours.toFixed(1) + ' 小时前（阈值 ' + String(options.maxAgeHours) + ' 小时）',
    }
  }
  return { stale: false, message: '日报新鲜: 最近一份在 ' + hours.toFixed(1) + ' 小时前' }
}

export function printIntegrity(issues: readonly IntegrityIssue[]): void {
  if (issues.length === 0) {
    process.stdout.write('库完整性: 通过（无孤立话题、无悬空引用）\n')
    return
  }
  process.stdout.write('库完整性: ' + String(issues.length) + ' 项问题\n')
  for (const issue of issues) {
    process.stdout.write(
      '  · ' + issue.label + '：' + String(issue.count) + ' 条（如 ' + issue.sample.join('、') + '）\n',
    )
  }
}

export function printDoctor(
  reports: readonly SourceHealthReport[],
  lastFailures: ReadonlyMap<string, LastFailure> = new Map(),
  consecutiveFailures: ReadonlyMap<string, number> = new Map(),
): void {
  if (reports.length === 0) {
    process.stdout.write('数据库里还没有源。先跑 pnpm seed。\n')
    return
  }

  const counts = { healthy: 0, degraded: 0, blocked: 0, stale: 0 }
  for (const report of reports) {
    counts[report.health] += 1
  }

  process.stdout.write(
    '源体检：共 ' +
      String(reports.length) +
      ' 个 · healthy ' +
      String(counts.healthy) +
      ' · degraded ' +
      String(counts.degraded) +
      ' · blocked ' +
      String(counts.blocked) +
      ' · stale ' +
      String(counts.stale) +
      '\n\n',
  )

  for (const report of reports) {

    const failure =
      report.health === 'healthy' ? undefined : lastFailures.get(report.sourceId)

    const failureNote =
      failure === undefined
        ? ''
        : ' · 上次失败[' +
          classifySourceFailure(failure.code, failure.message).label +
          ']: ' +
          (failure.message.length > 80 ? failure.message.slice(0, 80) + '…' : failure.message)

    const streak = consecutiveFailures.get(report.sourceId) ?? 0
    const streakNote = streak < 2 ? '' : ' · 连续失败 ' + String(streak) + ' 次'

    process.stdout.write(
      ICONS[report.health] +
        ' ' +
        report.health.padEnd(9) +
        ' ' +
        report.sourceId.padEnd(20) +
        ' ' +
        report.detail +
        streakNote +
        ' → ' +
        report.suggestion +
        failureNote +
        '\n',
    )
  }
}
