import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { countBoardTopics, listBoardTopics } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { pageParamsFromTotal, resolvePageNumber } from '../../../../src/static-pages'
import {
  formatAge,
  TOPIC_PAGE_SIZE,
  TopicIndex,
} from '../../../../components/topic-index'

export const dynamicParams = false

export function generateStaticParams(): { page: string }[] {

  return pageParamsFromTotal(countBoardTopics(getDatabase(), 'any'), TOPIC_PAGE_SIZE)
}

export async function generateMetadata(props: {
  params: Promise<{ page: string }>
}): Promise<Metadata> {
  const { page } = await props.params
  return { title: '全部话题 · 第 ' + page + ' 页' }
}

export default async function TopicsPageN(props: { params: Promise<{ page: string }> }) {
  const { page: rawPage } = await props.params
  const database = getDatabase()
  const total = countBoardTopics(database, 'any')
  const page = resolvePageNumber(rawPage, total, TOPIC_PAGE_SIZE)
  if (page === null) {
    notFound()
  }

  const topics = listBoardTopics(database, {
    limit: TOPIC_PAGE_SIZE,
    offset: (page - 1) * TOPIC_PAGE_SIZE,
    status: 'any',
  })
  const now = Math.floor(Date.now() / 1000)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/topics" className="hover:text-neutral-300">
          ← 全部话题
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">全部话题 · 第 {page} 页</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {total} 个 · 每页 {TOPIC_PAGE_SIZE} 个 · 按分数排序
        </p>
      </header>

      <TopicIndex
        rows={topics.map((topic) => ({
          id: topic.id,
          title: topic.canonicalTitle,
          platformCount: topic.platformCount,
          heat: topic.heat,
          score: topic.score,
          ageLabel: formatAge(topic.lastSeenAt, now),
        }))}
        page={page}
        total={total}
      />
    </main>
  )
}
