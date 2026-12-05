import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { buildTopicTimeline, countTags, explainCluster, findRelatedTopics, utcDayKeyOf } from '@hotlens/core'
import {
  getTopicWithItems,
  listBoardTopics,
  listEveryTopicRef,
  listDigestsForTopic,
  listSources,
  listTopicMetrics,
} from '@hotlens/database'

import { getDatabase } from '../../../src/db'
import { parseScoreBreakdown } from '@hotlens/util'

import { TopicActions } from '../../../components/topic-actions'
import { PersonalizationButtons } from '../../../components/personalization-buttons'
import { ItemReadLink } from '../../../components/item-read-link'

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

const MIN_POINTS_FOR_CHART = 2

const SAME_DAY_SHOWN = 6

function HeatTrend({ points }: { points: readonly { at: number; heat: number }[] }) {
  if (points.length < MIN_POINTS_FOR_CHART) {
    return (
      <p className="text-xs text-neutral-600">
        采样点不足（{points.length} 个），再跑几轮就能看到热度曲线。
      </p>
    )
  }

  const width = 320
  const height = 64
  const padding = 4
  const heats = points.map((point) => point.heat)
  const max = Math.max(...heats, 1)
  const min = Math.min(...heats, 0)
  const span = max - min || 1

  const coordinates = points.map((point, index) => {
    const x = padding + (index / (points.length - 1)) * (width - padding * 2)
    const y = height - padding - ((point.heat - min) / span) * (height - padding * 2)
    return x.toFixed(1) + ',' + y.toFixed(1)
  })

  return (
    <figure className="mt-2">
      <svg
        viewBox={'0 0 ' + String(width) + ' ' + String(height)}
        width={width}
        height={height}
        role="img"
        aria-label="跨平台热度曲线"
        className="overflow-visible rounded border border-neutral-900 bg-neutral-950"
      >
        <polyline
          points={coordinates.join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          className="text-emerald-400"
        />
      </svg>
      <figcaption className="mt-1 text-xs text-neutral-600">
        {points.length} 个采样点 · 峰值 {Math.round(max)} ·{' '}
        {formatTime(points[0]?.at ?? 0)} → {formatTime(points[points.length - 1]?.at ?? 0)}
      </figcaption>
    </figure>
  )
}

const EMPTY_TOPIC_ID = '_empty'

export const dynamicParams = false

export function generateStaticParams(): { id: string }[] {

  const refs = listEveryTopicRef(getDatabase())
  if (refs.length === 0) {
    return [{ id: EMPTY_TOPIC_ID }]
  }
  return refs.map((ref) => ({ id: ref.id }))
}

export async function generateMetadata(props: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await props.params
  const detail = getTopicWithItems(getDatabase(), id)
  if (detail === undefined) {
    return { title: '话题不存在' }
  }

  const { topic } = detail
  return {
    title: topic.canonicalTitle,
    description:
      String(topic.platformCount) +
      ' 个平台在讨论 · 归一化热度 ' +
      topic.heat.toFixed(1) +
      ' · 首发于 ' +
      formatTime(topic.firstSeenAt),
    alternates: { canonical: '/topics/' + topic.id },
  }
}

export default async function TopicDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const database = getDatabase()
  const detail = getTopicWithItems(database, id)

  if (detail === undefined) {
    notFound()
  }

  const { topic, items } = detail
  const first = items[0]
  const metrics = listTopicMetrics(database, topic.id)

  const sourceName = new Map(listSources(database).map((source) => [source.id, source.name] as const))
  const nameOf = (sourceId: string): string => sourceName.get(sourceId) ?? sourceId

  const topicTags = countTags(items.map((item) => item.tags))

  const explanation = explainCluster(items.map((item) => item.title))

  const digests = listDigestsForTopic(database, topic.id, 5)

  const breakdown = parseScoreBreakdown(topic.scoreBreakdown)

  const firstTimeBySource = new Map<string, number>()
  for (const item of items) {
    const at = item.publishedAt ?? topic.firstSeenAt
    const known = firstTimeBySource.get(item.sourceId)
    if (known === undefined || at < known) {
      firstTimeBySource.set(item.sourceId, at)
    }
  }
  const spread = [...firstTimeBySource.entries()].sort((left, right) => left[1] - right[1])
  const spreadStart = spread[0]?.[1] ?? topic.firstSeenAt
  const timeline = buildTopicTimeline(
    items.map((item) => ({
      id: item.id,
      title: item.title,
      sourceId: item.sourceId,
      publishedAt: item.publishedAt ?? null,
    })),
    topic.firstSeenAt,
  )

  const formatDelta = (unixSeconds: number): string => {
    const minutes = Math.round((unixSeconds - spreadStart) / 60)
    if (minutes <= 0) return '最早'
    if (minutes < 60) return '+' + String(minutes) + ' 分'
    const hours = Math.floor(minutes / 60)
    const restMinutes = minutes % 60
    return '+' + String(hours) + ' 小时' + (restMinutes === 0 ? '' : ' ' + String(restMinutes) + ' 分')
  }

  const related = findRelatedTopics(
    { id: topic.id, title: topic.canonicalTitle },
    listBoardTopics(database, { limit: 200, status: 'any' }).map((candidate) => ({
      id: candidate.id,
      title: candidate.canonicalTitle,
      score: candidate.score,
    })),
    { limit: 5 },
  )

  const day = utcDayKeyOf(topic.firstSeenAt)
  const sameDay = listBoardTopics(database, { day, limit: 200, status: 'any' }).filter(
    (candidate) => candidate.id !== topic.id,
  )

  return (
    <main className="pt-10">
      <nav className="mb-6 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 返回看板
        </Link>
      </nav>

      <header className="border-b border-neutral-800 pb-6">
        <h1 className="text-xl font-semibold leading-snug">
              {topic.status === 'faded' ? (
                <span className="mr-2 rounded bg-neutral-800 px-1.5 py-0.5 align-middle text-xs font-normal text-neutral-400">
                  已退场
                </span>
              ) : null}
              {topic.canonicalTitle}
            </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
          <span className="tabular text-neutral-400">{topic.platformCount} 个平台在讨论</span>
          <span aria-hidden="true">·</span>
          <span className="tabular">归一化热度 {topic.heat.toFixed(1)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular">score {topic.score.toFixed(2)}</span>
          {breakdown === null ? null : (
            <span className="tabular text-neutral-600" title="分数 = 权重 × 各分量之和，再减去扣分">
              热度分项 {breakdown.heat.toFixed(2)}（归一化 {breakdown.heatNorm.toFixed(2)}） · 新鲜度{' '}
              {breakdown.freshness.toFixed(2)} · 来源权重{' '}
              {breakdown.sourceWeight.toFixed(2)} · 个人 {breakdown.personal.toFixed(2)}
              {breakdown.penalty > 0 ? ' · 扣分 ' + breakdown.penalty.toFixed(2) : ''}
              {breakdown.matchedFilters.length === 0
                ? ''
                : ' · 命中规则 ' + breakdown.matchedFilters.join('、')}
            </span>
          )}
          {breakdown?.weights === null || breakdown === null ? null : (
            <span className="tabular text-neutral-600" title="各分量乘以权重后的贡献，负值来自 mute 规则">
              加权 热度分项 {breakdown.weights.heat.toFixed(2)}×{breakdown.heat.toFixed(2)}=
              {(breakdown.weights.heat * breakdown.heat).toFixed(2)} · 新鲜度{' '}
              {breakdown.weights.freshness.toFixed(2)}×{breakdown.freshness.toFixed(2)}=
              {(breakdown.weights.freshness * breakdown.freshness).toFixed(2)} · 个人{' '}
              {breakdown.weights.personal.toFixed(2)}×{breakdown.personal.toFixed(2)}=
              {(breakdown.weights.personal * breakdown.personal).toFixed(2)} · 源权重{' '}
              {breakdown.weights.sourceWeight.toFixed(2)}×{breakdown.sourceWeight.toFixed(2)}=
              {(breakdown.weights.sourceWeight * breakdown.sourceWeight).toFixed(2)}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>首发 {formatTime(topic.firstSeenAt)}</span>
        </p>
        <TopicActions topicId={topic.id} title={topic.canonicalTitle} />
        <div className="mt-3">
          <PersonalizationButtons dimension="topic" id={topic.id} name={topic.canonicalTitle} />
        </div>
        {explanation.sharedEntities.length > 0 ? (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
            <span className="text-neutral-600">合并依据</span>
            {explanation.sharedEntities.map((entity) => (
              <span key={entity} className="rounded border border-neutral-800 px-1.5 py-0.5">
                {entity}
              </span>
            ))}
            <span className="text-neutral-600">（{explanation.considered} 条原文的共同片段）</span>
          </p>
        ) : null}
        {first !== undefined ? (
          <p className="mt-1 text-xs text-neutral-600">首发来源：{nameOf(first.sourceId)}</p>
        ) : null}
      </header>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          热度趋势
        </h2>
        <HeatTrend points={metrics} />
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          传播顺序（{spread.length} 个平台）
        </h2>
        <ol className="space-y-1 text-xs text-neutral-500">
          {spread.map(([sourceId, at], index) => (
            <li key={sourceId} className="flex flex-wrap items-center gap-x-2">
              <span className={index === 0 ? 'text-neutral-200' : 'text-neutral-400'}>
                {nameOf(sourceId)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular">{formatTime(at)}</span>
              <span aria-hidden="true">·</span>
              <span className={index === 0 ? 'text-emerald-500' : 'tabular'}>{formatDelta(at)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          事件脉络（{timeline.entries.length} 条原文 / {timeline.sourceCount} 个平台）
        </h2>
        <p className="mb-2 text-xs text-neutral-600">
          按发布时间升序；缺失时间按话题首发时间排列。「同日」用 UTC 口径，与 /days 一致。
        </p>
        <ol className="space-y-1 text-xs text-neutral-500">
          {timeline.entries.map((entry, index) => (
            <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className="tabular text-neutral-600">{formatTime(entry.at)}</span>
              <span className="tabular">{entry.deltaSeconds <= 0 ? '最早' : '+' + String(Math.round(entry.deltaSeconds / 60)) + ' 分'}</span>
              <span className="text-neutral-400">{nameOf(entry.sourceId)}</span>
              <span className={index === 0 ? 'text-neutral-200' : 'text-neutral-300'}>{entry.title}</span>
              {entry.sameDayAsPrevious ? (
                <span className="rounded border border-neutral-800 px-1 text-neutral-600">同日</span>
              ) : null}
              {entry.titleChanged ? (
                <span className="rounded border border-amber-900/60 px-1 text-amber-600">标题有变化</span>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
          各平台条目（{items.length}）
        </h2>
        <p className="mb-2 text-xs text-neutral-600">
          本站只保存标题与摘要，不缓存正文；摘要缺失时标为「无摘要」，请点原文阅读。
        </p>
        <ul className="divide-y divide-neutral-900">
          {items.map((item) => (
            <li key={item.id} className="py-3">
              <ItemReadLink
                itemId={item.id}
                href={item.url}
                className="text-sm text-neutral-200 hover:text-white"
              >
                {item.title}
              </ItemReadLink>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                <span>{nameOf(item.sourceId)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">
                  {item.publishedAt === null ? '时间未知' : formatTime(item.publishedAt)}
                </span>
                {item.metrics === null ? null : (
                  <>
                    {item.metrics.rank === undefined ? null : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular text-neutral-500">
                          {nameOf(item.sourceId)} 第 {item.metrics.rank} 名
                        </span>
                      </>
                    )}
                    {item.metrics.heat === undefined ? null : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">原始热度 {Math.round(item.metrics.heat)}</span>
                      </>
                    )}
                    {item.metrics.heatNorm === undefined ? null : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular text-neutral-500">
                          同源归一 {item.metrics.heatNorm.toFixed(2)}
                        </span>
                      </>
                    )}
                    {item.metrics.comments === undefined ? null : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">{item.metrics.comments} 条评论</span>
                      </>
                    )}
                  </>
                )}
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-neutral-800 px-1.5 py-0.5 text-neutral-500"
                  >
                    {tag}
                  </span>
                ))}
                {item.summary !== null && item.summary !== '' ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="line-clamp-2">{item.summary}</span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-600">无摘要 · 正文请点原文</span>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {topicTags.length > 0 ? (
        <section className="mt-10 border-t border-neutral-900 pt-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
            相关标签（{topicTags.length}）
          </h2>
          <div className="flex flex-wrap gap-2">
            {topicTags.map((entry) => (
              <Link
                key={entry.tag}
                href={'/search?tag=' + encodeURIComponent(entry.tag)}
                className="flex items-baseline gap-1.5 rounded border border-neutral-800 px-2 py-1 text-xs text-neutral-300 hover:border-neutral-600 hover:text-white"
                title={'带这个标签的条目共 ' + String(entry.count) + ' 条'}
              >
                <span>{entry.tag}</span>
                <span className="tabular text-neutral-600">{entry.count}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {digests.length > 0 ? (
        <section className="mt-10 border-t border-neutral-900 pt-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
            出现在日报里（最近 {digests.length} 期）
          </h2>
          <ul className="space-y-1.5 text-sm">
            {digests.map((digest) => (
              <li key={digest.id}>
                <Link href={'/digests/' + String(digest.id)} className="text-neutral-300 underline hover:text-white">
                  {digest.window === 'weekly' ? '周报' : '日报'} #{digest.id}
                </Link>
                <span className="ml-2 text-xs text-neutral-600">
                  {new Date(digest.startedAt * 1000).toLocaleDateString('zh-CN')} 起
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section className="mt-10 border-t border-neutral-900 pt-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
            相关话题
          </h2>
          <ul className="space-y-2">
            {related.map((item) => (
              <li key={item.id}>
                <Link
                  href={'/topics/' + item.id}
                  className="text-sm text-neutral-300 hover:text-white"
                >
                  {item.title}
                </Link>
                <p className="mt-0.5 text-xs text-neutral-600">
                  共享 {item.sharedEntities.join('、')}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {sameDay.length > 0 ? (
        <section className="mt-10 border-t border-neutral-900 pt-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
            同一天首发（{sameDay.length}）
          </h2>
          <ul className="space-y-2">
            { }
            {sameDay.slice(0, SAME_DAY_SHOWN).map((candidate) => (
              <li key={candidate.id}>
                <Link
                  href={'/topics/' + candidate.id}
                  className="text-sm text-neutral-300 hover:text-white"
                >
                  {candidate.status === 'faded' ? (
                    <span className="mr-2 rounded bg-neutral-800 px-1.5 py-0.5 align-middle text-xs font-normal text-neutral-400">
                      已退场
                    </span>
                  ) : null}
                  {candidate.canonicalTitle}
                </Link>
                <span className="ml-2 text-xs text-neutral-600">
                  {candidate.platformCount} 个平台 · score {candidate.score.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
          {sameDay.length > SAME_DAY_SHOWN ? (
            <p className="mt-3 text-xs text-neutral-600">
              这里只列了前 {SAME_DAY_SHOWN} 个，另有 {sameDay.length - SAME_DAY_SHOWN} 个。
            </p>
          ) : null}
          <p className="mt-3 text-xs text-neutral-600">
            <Link href={'/days/' + day} className="text-neutral-400 hover:text-white">
              查看这一天（{day}）的全部话题 →
            </Link>
          </p>
        </section>
      ) : null}
    </main>
  )
}
