import type { Metadata } from 'next'
import Link from 'next/link'

import { countBoardTopics, listBoardTopics } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { formatAge, TOPIC_PAGE_SIZE, TopicIndex } from '../../components/topic-index'

export const metadata: Metadata = {
  title: '全部话题',
  description: '按分数排序的全部话题，可翻页回看。',
}

export default function TopicsIndexPage() {
  const database = getDatabase()

  const total = countBoardTopics(database, 'any')
  const topics = listBoardTopics(database, { limit: TOPIC_PAGE_SIZE, offset: 0, status: 'any' })
  const now = Math.floor(Date.now() / 1000)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/faded" className="hover:text-neutral-300">
          已退场话题
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/days" className="hover:text-neutral-300">
          每日归档
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
        <Link href="/tags" className="hover:text-neutral-300">
          标签
        </Link>
        <Link href="/collections" className="hover:text-neutral-300">
          专题
        </Link>
      </nav>

      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">全部话题</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {total} 个 · 每页 {TOPIC_PAGE_SIZE} 个 · 按分数排序
        </p>
      </header>

      {topics.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有跨平台话题。先跑一轮 <code className="text-neutral-400">pnpm hotlens run</code>。
        </p>
      ) : (
        <TopicIndex
          rows={topics.map((topic) => ({
            id: topic.id,
            title: topic.canonicalTitle,
            platformCount: topic.platformCount,
            heat: topic.heat,
            score: topic.score,
            ageLabel: formatAge(topic.lastSeenAt, now),
          }))}
          page={1}
          total={total}
        />
      )}
    </main>
  )
}
