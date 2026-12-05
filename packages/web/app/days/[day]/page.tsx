import Link from 'next/link'
import { notFound } from 'next/navigation'

import { findDigestIdForDay, listBoardTopics, listTopicDays } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

export const dynamicParams = false

const EMPTY_DAY = '_empty'

export function generateStaticParams(): { day: string }[] {
  const days = listTopicDays(getDatabase())
  if (days.length === 0) return [{ day: EMPTY_DAY }]
  return days.map((entry) => ({ day: entry.day }))
}

export default async function DayPage(props: { params: Promise<{ day: string }> }) {
  const { day } = await props.params

  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) notFound()

  const database = getDatabase()

  const topics = listBoardTopics(database, { day, limit: 200, status: 'any' })
  if (topics.length === 0) notFound()

  const digestId = findDigestIdForDay(database, day)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/days" className="hover:text-neutral-300">
          ← 每日归档
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="tabular text-xl font-semibold tracking-tight">{day}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          这一天首次出现的 {topics.length} 个话题（含已退场的，按分数排序）
          {digestId === null ? null : (
            <>
              {' · '}
              <Link href={'/digests/' + String(digestId)} className="text-neutral-300 underline hover:text-white">
                这一天的日报 #{digestId}
              </Link>
            </>
          )}
        </p>
      </header>

      <ol className="divide-y divide-neutral-900">
        {topics.map((topic) => (
          <li key={topic.id} className="py-4">
            <Link href={'/topics/' + topic.id} className="group block">
              <h2 className="text-base font-medium leading-snug text-neutral-100 group-hover:text-white">
                {topic.canonicalTitle}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                <span className="tabular text-neutral-400">{topic.platformCount} 个平台</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">归一化热度 {topic.heat.toFixed(1)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">score {topic.score.toFixed(2)}</span>
              </p>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  )
}
