import type { Metadata } from 'next'
import Link from 'next/link'

import {
  countDigests,
  countDigestsSince,
  countPushedDigests,
  getLibraryTotals,
  getTopicLifecycle,
  listDailyStats,
  listSourceContribution,
} from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { labelOf, TRIGGER_LABELS } from '../../src/labels'

const TREND_DAYS = 14

const STALE_AFTER_HOURS = 36

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

function formatAge(unixSeconds: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - unixSeconds) / 60))
  if (minutes < 60) return String(minutes) + ' 分钟前'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return String(hours) + ' 小时前'
  return String(Math.round(hours / 24)) + ' 天前'
}

export const metadata: Metadata = {
  title: '运行统计',
  description: '累计数字、每日趋势、话题生命周期与数据新鲜度。',
}

export default function StatsPage() {
  const database = getDatabase()
  const totals = getLibraryTotals(database)

  const digestsLast30Days = countDigestsSince(database, Math.floor(Date.now() / 1000) - 30 * 24 * 3600)

  const pushedDigests = countPushedDigests(database)
  const totalDigests = countDigests(database)
  const contributions = listSourceContribution(database, 10)
  const daily = listDailyStats(database, TREND_DAYS)
  const lifecycle = getTopicLifecycle(database)

  const now = Math.floor(Date.now() / 1000)
  const dataAgeHours =
    totals.lastDataAt === null ? null : Math.max(0, (now - totals.lastDataAt) / 3600)
  const stale = dataAgeHours === null || dataAgeHours > STALE_AFTER_HOURS

  const maxItems = daily.reduce((max, day) => Math.max(max, day.items), 0)
  const scale = maxItems === 0 ? 1 : maxItems

  const overview: readonly { label: string; value: string; hint: string }[] = [
    { label: '抓取轮次', value: String(totals.runs), hint: String(totals.okRuns) + ' 轮 ok' },
    { label: '条目', value: String(totals.items), hint: '去重前的原文条数' },
    { label: '活跃话题', value: String(totals.topics), hint: '≥2 个平台报道同一事件' },
    { label: '日报', value: String(totals.digests), hint: '存于 digests 表' },
    {
      label: '源',
      value: String(totals.enabledSources) + ' / ' + String(totals.sources),
      hint: '启用 / 总数',
    },
  ]

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/runs" className="hover:text-neutral-300">
          运行历史
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/health" className="hover:text-neutral-300">
          源健康度
        </Link>
        <Link href="/digests" className="hover:text-neutral-300">
          日报归档
        </Link>
        <Link href="/data" className="hover:text-neutral-300">
          数据入口
        </Link>
      </nav>

      <header className="mb-8 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">运行统计</h1>
        <p className="mt-1 text-xs text-neutral-500">
          最近一次抓到数据{' '}
          {totals.lastDataAt === null ? '从未' : formatAge(totals.lastDataAt, now)}
          {' · '}
          最近一次运行{' '}
          {totals.lastRunAt === null ? '从未' : formatAge(totals.lastRunAt, now)}
          {totals.lastRunTrigger === null
            ? ''
            : '（' + labelOf(TRIGGER_LABELS, totals.lastRunTrigger) + '）'}
          { }
          { }
          {totals.runs > 0
            ? ' · 无失败 ' +
              String(totals.okRuns) +
              ' 轮 · 部分成功 ' +
              String(totals.partialRuns) +
              ' 轮 · 全失败 ' +
              String(totals.failedRuns) +
              ' 轮'
            : ''}
        </p>
        {stale ? (
          <p className="mt-2 rounded border border-amber-900/60 bg-amber-950/20 px-3 py-2 text-xs text-amber-600">
            {totals.lastDataAt === null
              ? '一次都没抓到过数据。检查源配置或网络。'
              : '已经有超过 ' + String(STALE_AFTER_HOURS) + ' 小时没有新数据进来了。'}
            {' '}CI 里的 hotlens doctor --max-age 会因此让构建失败——这是有意的：
            静默部署一个空站比构建失败更糟。
          </p>
        ) : null}
      </header>

      <section className="mb-10" aria-label="累计数字">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {overview.map((item) => (
            <div key={item.label} className="rounded border border-neutral-900 px-3 py-3">
              <dt className="text-xs text-neutral-600">{item.label}</dt>
              <dd className="tabular mt-1 text-xl text-neutral-100">{item.value}</dd>
              <p className="mt-0.5 text-xs text-neutral-700">{item.hint}</p>
            </div>
          ))}
        </dl>
      </section>

      <section className="mb-10" aria-label="各源贡献">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          各源贡献（按参与话题数）
        </h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-neutral-600">
            <tr>
              <th scope="col" className="py-1 font-normal">源</th>
              <th scope="col" className="py-1 text-right font-normal">条目</th>
              <th scope="col" className="py-1 text-right font-normal">参与话题</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-900">
            {contributions.map((row) => (
              <tr key={row.sourceId}>
                <td className="py-1">
                  <Link href={'/source/' + encodeURIComponent(row.sourceId)} className="text-neutral-300 hover:text-white">
                    {row.sourceName}
                  </Link>
                </td>
                <td className="tabular py-1 text-right text-neutral-400">{row.itemCount}</td>
                <td className="tabular py-1 text-right text-neutral-400">{row.topicCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-neutral-600">
          条目多不等于贡献大：转载多、标题雷同的源条目很多却几乎不新增事件。
        </p>
      </section>

      <section className="mb-10" aria-label="日报频率">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          日报频率（构建前 30 天）
        </h2>
        <p className="text-sm text-neutral-400">
          共 <span className="tabular text-neutral-200">{digestsLast30Days}</span> 份
          {digestsLast30Days === 0 ? '——最近没生成过日报' : ''}
          <span className="ml-2 text-xs text-neutral-600">
            （日均 {digestsLast30Days === 0 ? '0' : (digestsLast30Days / 30).toFixed(2)} 份；静态站相对构建时刻计算）
          </span>
        </p>
        <p className="mt-2 text-sm text-neutral-400">
          已推送 <span className="tabular text-neutral-200">{pushedDigests}</span> / {totalDigests} 份
          {pushedDigests === 0
            ? '（还没成功推送过：在 config/ranking.yaml 的 digest.channels 里配一个 webhook 或邮箱）'
            : null}
        </p>
      </section>

      <section className="mb-10" aria-label="话题生命周期">
        <header className="mb-3 border-b border-neutral-800 pb-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            话题生命周期
          </h2>
        </header>
        <dl className="grid grid-cols-3 gap-3">
          <div className="rounded border border-neutral-900 px-3 py-3">
            <dt className="text-xs text-neutral-600">活跃</dt>
            <dd className="tabular mt-1 text-xl text-neutral-100">{lifecycle.active}</dd>
            <p className="mt-0.5 text-xs text-neutral-700">最近仍被报道</p>
          </div>
          <div className="rounded border border-neutral-900 px-3 py-3">
            <dt className="text-xs text-neutral-600">已退场</dt>
            <dd className="tabular mt-1 text-xl text-neutral-100">{lifecycle.faded}</dd>
            <p className="mt-0.5 text-xs text-neutral-700">
              超过 fade_after_hours 没新报道
            </p>
          </div>
          <div className="rounded border border-neutral-900 px-3 py-3">
            <dt className="text-xs text-neutral-600">平均存活</dt>
            <dd className="tabular mt-1 text-xl text-neutral-100">
              {lifecycle.avgLifetimeHours === null
                ? '—'
                : lifecycle.avgLifetimeHours.toFixed(1) + ' 小时'}
            </dd>
            <p className="mt-0.5 text-xs text-neutral-700">
              首次与最后报道的间隔
            </p>
          </div>
        </dl>
        <p className="mt-2 text-xs text-neutral-600">
          平均存活只有几小时说明话题刚冒头就被挤掉；几十小时才像真正在发酵的事件。
          {' '}退场的话题仍可从 <Link href="/days" className="text-neutral-400 hover:text-neutral-200">每日归档</Link> 回看。
        </p>
      </section>

      <section aria-label="每日抓取趋势">
        <header className="mb-3 flex items-baseline justify-between border-b border-neutral-800 pb-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            最近 {TREND_DAYS} 天
          </h2>
          <p className="text-xs text-neutral-600">柱子长度 = 当天入过的条目数（相对最大值）</p>
        </header>

        {daily.length === 0 ? (
          <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
            这个窗口内没有抓取记录。跑一次{' '}
            <code className="text-neutral-400">pnpm hotlens run</code> 就有了。
          </p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-600">
                <th className="w-24 pb-2 font-normal">日期</th>
                <th className="w-20 pb-2 text-right font-normal">轮次</th>
                <th className="w-24 pb-2 text-right font-normal">条目</th>
                <th className="w-20 pb-2 text-right font-normal">话题</th>
                <th className="pb-2 pl-3 font-normal">趋势</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((day) => {
                const width = Math.round((day.items / scale) * 100)
                return (
                  <tr key={day.day} className="border-t border-neutral-900">
                    <td className="tabular py-2 text-neutral-400">{day.day}</td>
                    <td className="tabular py-2 text-right text-neutral-400">
                      {day.runs}
                      {day.okRuns < day.runs ? (
                        <span className="text-amber-600"> ({day.okRuns} ok)</span>
                      ) : null}
                    </td>
                    <td className="tabular py-2 text-right text-neutral-300">{day.items}</td>
                    <td className="tabular py-2 text-right text-neutral-300">{day.topics}</td>
                    <td className="py-2 pl-3">
                      <span
                        className="block h-2 rounded-sm bg-neutral-700"
                        style={{ width: Math.max(2, width) + '%' }}
                        aria-hidden="true"
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        按 UTC 日期分组（趋势对比不涉及时区细节）· 数据截至构建时刻
        {totals.lastRunAt === null ? '' : '（' + formatTime(totals.lastRunAt) + '）'}
      </footer>
    </main>
  )
}
