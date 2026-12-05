import type { Metadata } from 'next'
import Link from 'next/link'

import { assessSourcesHealth, classifySourceFailure, sourceLifecycle, type SourceHealth } from '@hotlens/core'
import {
  checkIntegrity,
  listConsecutiveFailures,
  listLastFailureDetails,
  listSourceRunHistory,
  listSourceStats,
  getLatestDigestStartedAt,
} from '@hotlens/database'

import { getDatabase } from '../../src/db'

const HISTORY_LIMIT = 10

const HEALTH_STYLE: Record<SourceHealth, { label: string; icon: string; className: string }> = {
  healthy: { label: '健康', icon: '✓', className: 'text-emerald-400' },
  degraded: { label: '降级', icon: '!', className: 'text-amber-400' },
  blocked: { label: '被拒', icon: '×', className: 'text-rose-400' },
  stale: { label: '过期', icon: '?', className: 'text-neutral-500' },
}

const HEALTH_ORDER: Record<SourceHealth, number> = {
  stale: 0,
  blocked: 1,
  degraded: 2,
  healthy: 3,
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

function truncate(text: string, limit: number): string {
  return text.length > limit ? text.slice(0, limit) + '…' : text
}

function formatAge(unixSeconds: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - unixSeconds) / 60))
  if (minutes < 60) return String(minutes) + ' 分钟前'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return String(hours) + ' 小时前'
  return String(Math.round(hours / 24)) + ' 天前'
}

export const metadata: Metadata = {
  title: '源健康度',
  description: '每个源的抓取状态、成功率与上次失败原因。',
}

export default function HealthPage() {
  const database = getDatabase()

  const stats = listSourceStats(database)
  const latestDigestAt = getLatestDigestStartedAt(database)

  const now = stats.reduce((latest, stat) => Math.max(latest, stat.lastOkAt ?? 0), 0)
  const digestHours = latestDigestAt === null ? null : Math.max(0, now - latestDigestAt) / 3600
  const history = listSourceRunHistory(database, HISTORY_LIMIT)

  const lastFailures = listLastFailureDetails(database)
  const streaks = listConsecutiveFailures(database)

  const consecutiveFailures = listConsecutiveFailures(database)

  const integrity = checkIntegrity(database)

  const reports = assessSourcesHealth(
    stats.map((stat) => ({
      sourceId: stat.sourceId,
      samples: history.get(stat.sourceId) ?? [],
      intervalMin: stat.intervalMin,
    })),
    now,
  )

  const reportById = new Map(reports.map((report) => [report.sourceId, report]))
  const ordered = [...stats].sort((a, b) => {
    const ha = reportById.get(a.sourceId)?.health ?? 'stale'
    const hb = reportById.get(b.sourceId)?.health ?? 'stale'
    return HEALTH_ORDER[ha] - HEALTH_ORDER[hb] || a.sourceId.localeCompare(b.sourceId)
  })

  const counts: Record<SourceHealth, number> = { healthy: 0, degraded: 0, blocked: 0, stale: 0 }
  for (const stat of stats) {
    const health = reportById.get(stat.sourceId)?.health ?? 'stale'
    counts[health] += 1
  }

  const failureClasses = stats
    .filter((stat) => (reportById.get(stat.sourceId)?.health ?? 'stale') !== 'healthy')
    .flatMap((stat) => {
      const failure = lastFailures.get(stat.sourceId)
      return failure === undefined ? [] : [classifySourceFailure(failure.code, failure.message)]
    })
  const failureByCategory = new Map<string, { label: string; count: number }>()
  for (const failure of failureClasses) {
    const entry = failureByCategory.get(failure.category)
    if (entry === undefined) {
      failureByCategory.set(failure.category, { label: failure.label, count: 1 })
    } else {
      entry.count += 1
    }
  }
  const failureTotal = failureClasses.length

  return (
    <main className="pt-10">
      <nav className="mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-5">
        <h1 className="text-xl font-semibold tracking-tight">源健康度</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {digestHours === null
            ? '还没有生成过日报'
            : '日报：最近一份在 ' + digestHours.toFixed(1) + ' 小时前（构建时计算）'}
          {' · '}
          <Link href="/digests" className="text-neutral-400 hover:text-neutral-200">
            日报归档
          </Link>
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          共 {stats.length} 个源 ·
          {(['healthy', 'degraded', 'blocked', 'stale'] as const).map((health) => (
            <span key={health} className={HEALTH_STYLE[health].className}>
              {' '}
              {HEALTH_STYLE[health].label} {counts[health]}
            </span>
          ))}
        </p>
        {failureTotal > 0 ? (
          <p className="mt-1 text-xs text-neutral-500">
            故障分类：
            {[...failureByCategory.values()].map((entry) => (
              <span key={entry.label}>
                {' '}
                {entry.label} {entry.count}
              </span>
            ))}
          </p>
        ) : null}
      </header>

      <section className="mb-6 rounded-md border border-neutral-800 p-3 text-xs">
        <h2 className="text-sm font-semibold text-neutral-200">库完整性</h2>
        {integrity.length === 0 ? (
          <p className="mt-1 text-neutral-500">通过（无孤立话题、无悬空引用）</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {integrity.map((issue) => (
              <li key={issue.code} className="text-amber-400">
                {issue.label}：{issue.count} 条（如 {issue.sample.join('、')}）
              </li>
            ))}
          </ul>
        )}
      </section>

      {stats.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          数据库里还没有源。先跑 <code className="text-neutral-400">pnpm seed</code>。
        </p>
      ) : (
        <ul className="divide-y divide-neutral-900">
          {ordered.map((stat) => {
            const report = reportById.get(stat.sourceId)
            const health = report?.health ?? 'stale'
            const style = HEALTH_STYLE[health]
            const successRate =
              stat.totalRuns === 0 ? null : Math.round((stat.okRuns / stat.totalRuns) * 100)
            const failure = lastFailures.get(stat.sourceId)
            const latestRun = history.get(stat.sourceId)?.[0]
            const latestLabel =
              latestRun === undefined
                ? null
                : latestRun.status === 'ok'
                  ? '成功'
                  : latestRun.status === 'empty'
                    ? '无新条目'
                    : latestRun.status === 'blocked'
                      ? '被拒'
                      : latestRun.status === 'skipped'
                        ? '跳过'
                        : '失败'
            const noUpdate =
              latestRun !== undefined &&
              (latestRun.status === 'ok' || latestRun.status === 'empty') &&
              now - latestRun.fetchedAt > stat.intervalMin * 60 * 2
            const lifecycle = sourceLifecycle({
              enabled: stat.enabled,
              consecutiveFailures: streaks[stat.sourceId] ?? 0,
              totalRuns: stat.totalRuns,
              errorCode: failure?.code ?? null,
              lastSuccessAt: stat.lastOkAt,
              now: Math.floor(Date.now() / 1000),
            })

            return (
              <li key={stat.sourceId} className="py-4">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className={'tabular w-4 text-sm ' + style.className}>{style.icon}</span>
                  <Link
                    href={'/source/' + stat.sourceId}
                    className="text-sm font-medium text-neutral-100 hover:text-white"
                  >
                    {stat.name}
                  </Link>
                  <span className={'text-xs ' + style.className}>{style.label}</span>
                  <span className="text-xs text-neutral-500" title={lifecycle.reason}>
                    生命周期：{lifecycle.label}
                  </span>
                  <Link
                    href={'/source/' + stat.sourceId}
                    className="font-mono text-xs text-neutral-600 hover:text-neutral-400"
                  >
                    {stat.sourceId}
                  </Link>
                  {!stat.enabled ? <span className="text-xs text-neutral-600">（已禁用）</span> : null}
                </div>

                <p className="mt-1 pl-7 text-xs text-neutral-600">{report?.detail ?? '无数据'}</p>

                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 pl-7 text-xs text-neutral-500">
                  <div>
                    <dt className="inline text-neutral-600">条目 </dt>
                    <dd className="tabular inline text-neutral-400">{stat.itemCount}</dd>
                  </div>
                  <div>
                    <dt className="inline text-neutral-600">成功率 </dt>
                    <dd className="tabular inline text-neutral-400">
                      {successRate === null ? '—' : String(successRate) + '%'}
                    </dd>
                    <span className="text-neutral-700">
                      {' '}
                      ({stat.okRuns}/{stat.totalRuns})
                    </span>
                  </div>
                  {(consecutiveFailures[stat.sourceId] ?? 0) >= 2 ? (
                    <div>
                      <dt className="inline text-neutral-600">连续失败 </dt>
                      <dd className="tabular inline text-amber-500">
                        {consecutiveFailures[stat.sourceId]} 次
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="inline text-neutral-600">平均耗时 </dt>
                    <dd className="tabular inline text-neutral-400">
                      {stat.avgMs === null ? '—' : String(stat.avgMs) + 'ms'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-neutral-600">上次成功 </dt>
                    <dd className="inline text-neutral-400">
                      {stat.lastOkAt === null ? '从未' : formatAge(stat.lastOkAt, now)}
                    </dd>
                  </div>
                  {latestRun === undefined || latestLabel === null ? null : (
                    <div>
                      <dt className="inline text-neutral-600">上次结果 </dt>
                      <dd className="inline text-neutral-400">
                        {latestLabel} · {latestRun.itemCount} 条 · {formatAge(latestRun.fetchedAt, now)}
                        {noUpdate ? '（无更新）' : ''}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="inline text-neutral-600">间隔 </dt>
                    <dd className="tabular inline text-neutral-400">{stat.intervalMin}min</dd>
                  </div>
                  <div>
                    <dt className="inline text-neutral-600">权重 </dt>
                    <dd className="tabular inline text-neutral-400">{stat.weight.toFixed(1)}</dd>
                  </div>
                  <div>
                    <dt className="inline text-neutral-600">分类 </dt>
                    <dd className="inline text-neutral-400">{stat.category}</dd>
                  </div>
                </dl>

                {health !== 'healthy' && report !== undefined ? (
                  <p className="mt-1 pl-7 text-xs text-amber-600/80">建议：{report.suggestion}</p>
                ) : null}

                {health !== 'healthy' && failure !== undefined ? (
                  <p className="mt-1 pl-7 text-xs text-red-500/70">
                    上次失败〔{classifySourceFailure(failure.code, failure.message).label}〕：
                    {truncate(failure.message, 120)}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        判定规则与 <code className="text-neutral-500">pnpm hotlens doctor</code> 完全一致（同一份
        core 逻辑）· 数据截至构建时刻
        {now > 0 ? '（' + formatTime(now) + '）' : ''}
      </footer>
    </main>
  )
}
