import Link from 'next/link'

import {
  countBoardTopics,
  countTopicsSince,
  listBoardTopics,
  listHeadlinesBySource,
  listSourceStats,
  type BoardOrder,
} from '@hotlens/database'

import { getLibraryTotals, listSourcesWithCounts } from '@hotlens/database'

import { getDatabase } from '../src/db'
import { TopicList } from './topic-list'
import { StateNotice } from './state-notice'
import { SavedSearchesPanel } from './saved-searches'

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

const ORDERS: readonly { key: BoardOrder; label: string; href: string }[] = [
  { key: 'score', label: '按分数', href: '/' },
  { key: 'time', label: '按时间', href: '/sorted/time' },
  { key: 'heat', label: '按归一热度', href: '/sorted/heat' },
]

const BOARD_LIMIT = 50

export function BoardView({ order }: { order: BoardOrder }) {
  const now = Math.floor(Date.now() / 1000)
  const database = getDatabase()
  const topics = listBoardTopics(database, { limit: BOARD_LIMIT, orderBy: order })

  const totalAnyTopics = countBoardTopics(database, 'any')
  const total = countBoardTopics(database)

  const recent = countTopicsSince(database, Math.floor(Date.now() / 1000) - 24 * 3600)

  const headlines = listHeadlinesBySource(database, { perSource: 2 })
  const sourceNameById = new Map(
    listSourcesWithCounts(database).map((source) => [source.id, source.name] as const),
  )

  const totals = getLibraryTotals(database)

  const failedSources = listSourceStats(database).filter(
    (source) =>
      source.enabled &&
      (source.lastOkAt === null || now - source.lastOkAt > source.intervalMin * 60 * 3),
  ).length
  const contributingSources = listSourcesWithCounts(database).filter(
    (source) => source.itemCount > 0,
  ).length
  const newest = topics.reduce<(typeof topics)[number] | undefined>(
    (earliest, topic) =>
      earliest === undefined || topic.firstSeenAt < earliest.firstSeenAt ? topic : earliest,
    undefined,
  )

  return (
    <main className="pt-10">
      <header className="mb-8 border-b border-neutral-800 pb-6">
        <h1 className="text-2xl font-semibold tracking-tight">热镜</h1>
        <p className="mt-1 text-xs text-neutral-500" title="静态站的这一项相对构建时刻计算">
          构建前 24 小时新增 <span className="tabular text-neutral-300">{recent}</span> 个话题
        </p>
        <p className="mt-1 text-sm text-neutral-400">
          同一事件跨平台只出现一次 · 共 {total} 个话题
          { }
          {topics.length < total ? (
            <>
              {'（当前显示前 ' + String(topics.length) + ' 个，'}
              <Link href="/topics" className="text-neutral-300 underline hover:text-white">
                看全部 {total} 个
              </Link>
              {'）'}
            </>
          ) : (
            ''
          )}
        </p>
        {failedSources > 0 ? (
          <p className="mt-1 text-xs text-amber-500">
            有 {failedSources} 个源超过 3 个抓取周期没有成功 ——{' '}
            <Link href="/health" className="underline hover:text-amber-300">
              看健康面板
            </Link>
          </p>
        ) : null}

        { }
        <p className="print-hide mt-2 text-xs text-neutral-600">
          <Link href="/categories" className="underline hover:text-neutral-300">
            按分类浏览
          </Link>
          {' · '}
          <Link href="/sources" className="underline hover:text-neutral-300">
            按来源浏览
          </Link>
          <span aria-hidden="true"> · </span>
          <Link href="/tags" className="underline hover:text-neutral-300">
            按标签浏览
          </Link>
        </p>

        <nav className="print-hide mt-2 flex flex-wrap gap-2 text-xs" aria-label="排序方式">
          {ORDERS.map((option) => (
            <Link
              key={option.key}
              href={option.href}
              className={
                option.key === order
                  ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-neutral-700 px-2 py-0.5 text-neutral-200 sm:min-h-0 sm:min-w-0'
                  : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-neutral-900 px-2 py-0.5 text-neutral-500 hover:text-neutral-300 sm:min-h-0 sm:min-w-0'
              }
            >
              {option.label}
            </Link>
          ))}
        </nav>

        <p className="mt-2 flex flex-wrap gap-4 text-xs text-neutral-500">
          <Link href="/stream" className="hover:text-neutral-300">
            综合流（全部原文）→
          </Link>
          <Link href="/health" className="hover:text-neutral-300">
            源健康度 →
          </Link>
          <Link href="/digests" className="hover:text-neutral-300">
            日报归档 →
          </Link>
          <Link href="/topics" className="hover:text-neutral-300">
            全部话题 →
          </Link>
          <Link href="/days" className="hover:text-neutral-300">
            每日归档 →
          </Link>
          <Link href="/stats" className="hover:text-neutral-300">
            运行统计 →
          </Link>
          <Link href="/data" className="hover:text-neutral-300">
            数据入口 →
          </Link>
          <Link href="/about" className="hover:text-neutral-300">
            关于 →
          </Link>
        </p>
        <form action="/search" className="mt-4 flex gap-2">
          <input
            name="q"
            type="search"
            placeholder="搜索标题与摘要…"
            aria-label="搜索标题与摘要"
            className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm outline-none placeholder:text-neutral-600 focus:border-neutral-600"
          />
          <button
            type="submit"
            className="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-300 hover:border-neutral-600"
          >
            搜索
          </button>
        </form>
      </header>

      <SavedSearchesPanel />

      {topics.length === 0 ? (
        <StateNotice state="empty" className="p-8 text-center">
          <p className="mt-2 text-xs">
            话题要求同一事件出现在 ≥ 2 个源。当前各源覆盖的内容大多不重叠，
            所以这一轮没有形成话题——但抓到的条目都在，去{' '}
            <Link href="/stream" className="text-neutral-300 underline hover:text-white">
              综合流
            </Link>{' '}
            能看到全部原文。
          </p>
        </StateNotice>
      ) : (
        <TopicList
          totalAnyTopics={totalAnyTopics}
          topics={topics.map((topic) => ({
            id: topic.id,
            title: topic.canonicalTitle,
            platformCount: topic.platformCount,
            heat: topic.heat,
            score: topic.score,
            lastSeenAt: topic.lastSeenAt,
            firstSeenAt: topic.firstSeenAt,

            ageLabel: formatAge(topic.lastSeenAt, now),

            platforms: [...new Set(topic.members.map((member) => member.sourceId))].map((id) => ({
              id,
              name: sourceNameById.get(id) ?? id,
            })),
          }))}
        />
      )}

      {topics.length > 0 && topics.length < 10 ? (
        <p className="mt-6 rounded border border-neutral-900 bg-neutral-950/40 px-3 py-2 text-xs text-neutral-500">
          库里共 {totals.items} 条原文来自 {contributingSources} 个源，
          其中只有 {topics.length} 个事件被两个以上平台同时报道——
          话题要求跨平台重复，所以单源内容不会出现在看板上。
          {' '}其余内容可以去
          <Link href="/stream" className="text-neutral-300 underline hover:text-white">
            全部原文
          </Link>
          按时间翻，或者直接
          <Link href="/search" className="text-neutral-300 underline hover:text-white">
            搜索
          </Link>
          。
        </p>
      ) : null}

      {headlines.length > 0 ? (
        <section className="mt-12">
          <header className="mb-3 flex items-baseline justify-between border-b border-neutral-800 pb-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              各站头条
            </h2>
            <p className="text-xs text-neutral-600">
              每个源取自己榜单最靠前的 2 条 · 按源内名次排，不跨源比热度
            </p>
          </header>
          <ul className="divide-y divide-neutral-900">
            {headlines.map((headline) => (
              <li key={headline.id} className="py-2.5">
                <a
                  href={headline.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-sm leading-snug text-neutral-300 hover:text-white"
                >
                  {headline.title}
                </a>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-neutral-600">
                  <Link
                    href={'/source/' + headline.sourceId}
                    className="text-neutral-500 hover:text-neutral-300"
                  >
                    {headline.sourceName}
                  </Link>
                  {headline.rankInSource !== null ? (
                    <span className="tabular text-neutral-700">#{headline.rankInSource}</span>
                  ) : null}
                  <span aria-hidden="true">·</span>
                  <Link href={'/category/' + headline.category} className="hover:text-neutral-400">
                    {headline.category}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        最早首发 {newest === undefined ? '—' : formatTime(newest.firstSeenAt)} · 数据全部在本机
      </footer>
    </main>
  )
}
