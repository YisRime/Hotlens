import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { classifySourceFailure } from '@hotlens/core'
import {
  lastSuccessAtBySource,
  listConsecutiveFailures,
  listLastFailureDetails,
  listSources,
  listSourcesWithCounts,
  listStreamItems,
  listTopicsForSource,
} from '@hotlens/database'

import { getDatabase } from '../../../src/db'
import { PersonalizationButtons } from '../../../components/personalization-buttons'
import { ItemReadLink } from '../../../components/item-read-link'

const SOURCE_LIMIT = 200

export const dynamicParams = false

export function generateStaticParams(): { id: string }[] {

  if (listSources(getDatabase()).length === 0) return [{ id: '_none' }]
  return listSources(getDatabase()).map((source) => ({ id: source.id }))
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export async function generateMetadata(props: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await props.params
  const summary = listSourcesWithCounts(getDatabase()).find((row) => row.id === id)
  const name = summary?.name ?? id
  return {
    title: name,
    description: name + ' 的最新条目。',
    alternates:
      (summary?.itemCount ?? 0) > 0
        ? { types: { 'application/rss+xml': '/source/' + id + '/feed.xml' } }
        : {},
  }
}

export default async function SourcePage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const database = getDatabase()

  const sources = listSourcesWithCounts(database)
  const current = sources.find((source) => source.id === id)

  const declared = current === undefined ? listSources(database).find((label) => label.id === id) : undefined
  const source = current ?? (declared === undefined ? undefined : { ...declared, itemCount: 0 })
  if (source === undefined) notFound()

  const items = listStreamItems(database, { limit: SOURCE_LIMIT, sourceId: id })

  const lastSuccess = lastSuccessAtBySource(database).get(id)
  const failureStreak = listConsecutiveFailures(database)[id] ?? 0
  const lastFailure = listLastFailureDetails(database).get(id)

  const topics = listTopicsForSource(database, id)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
        <Link href="/health" className="hover:text-neutral-300">
          源健康度
        </Link>
        <Link href={'/category/' + source.category} className="hover:text-neutral-300">
          分类 {source.category}
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">{source.name}</h1>
        <div className="mt-2">
          <PersonalizationButtons dimension="source" id={source.id} name={source.name} />
        </div>
        <p className="mt-1 text-xs text-neutral-500">
          {lastSuccess === undefined ? '从未成功抓取过' : '最近成功 ' + formatTime(lastSuccess)}
          {failureStreak > 0 ? ' · 连续失败 ' + String(failureStreak) + ' 次' : ''}
          {lastFailure === undefined
            ? null
            : ' · 上次失败〔' +
              classifySourceFailure(lastFailure.code, lastFailure.message).label +
              '〕：' +
              lastFailure.message}
        </p>
        <p className="mt-1 font-mono text-xs text-neutral-500">
          {source.id} · {source.kind} · {source.category} · {source.itemCount} 条
          { }
          {items.length < source.itemCount ? ' · 展示最近 ' + String(items.length) + ' 条' : ''}
        </p>
        {items.length < source.itemCount ? (
          <p className="mt-1 text-xs text-neutral-600">
            更早的条目可以在{' '}
            <a
              href={'/search?source=' + encodeURIComponent(source.id)}
              className="text-neutral-300 underline hover:text-white"
            >
              搜索页按来源查看
            </a>
            ——那里覆盖全部条目。
          </p>
        ) : null}
      </header>

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          这个源还没有条目。
        </p>
      ) : (
        <ul className="divide-y divide-neutral-900">
          {items.map((item) => (
            <li key={item.id} className="py-3">
              <ItemReadLink
                itemId={item.id}
                href={item.url}
                className="text-sm leading-snug text-neutral-200 hover:text-white"
              >
                {item.title}
              </ItemReadLink>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                <span className="tabular">{formatTime(item.publishedAt ?? item.fetchedAt)}</span>
                {item.topicId !== null ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link
                      href={'/topics/' + item.topicId}
                      className="text-emerald-500 hover:text-emerald-400"
                    >
                      已归入话题
                    </Link>
                  </>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}

      {topics.length > 0 ? (
        <section className="mt-8 border-t border-neutral-900 pt-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">
            这个源参与的话题（{topics.length}）
          </h2>
          <ul className="space-y-2">
            {topics.map((topic) => (
              <li key={topic.id}>
                <Link
                  href={'/topics/' + topic.id}
                  className="text-sm text-neutral-300 hover:text-white"
                >
                  {topic.canonicalTitle}
                </Link>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {topic.platformCount} 个平台在讨论 · 归一化热度 {topic.heat.toFixed(1)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        { }
        {source.itemCount > 0 ? (
          <>
            订阅这个源：
            <a
              href={'/source/' + source.id + '/feed.xml'}
              className="rounded border border-neutral-800 px-2 py-0.5 text-neutral-300 hover:border-neutral-600 hover:text-white"
            >
              RSS
            </a>
            <span className="ml-2 font-mono text-neutral-700">/source/{source.id}/feed.xml</span>
          </>
        ) : (
          <>这个源还没有抓到条目，暂时没有订阅地址。</>
        )}
      </footer>
    </main>
  )
}
