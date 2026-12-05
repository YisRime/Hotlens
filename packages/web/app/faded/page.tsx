import Link from 'next/link'
import type { Metadata } from 'next'

import { listBoardTopics } from '@hotlens/database'

import { getDatabase } from '../../src/db'

const FADED_LIMIT = 200

export const metadata: Metadata = {
  title: '已退场话题',
  description: '最近没有再被报道、已从看板退下的话题；仍可点进详情回看。',
}

export default function FadedTopicsPage() {
  const topics = listBoardTopics(getDatabase(), { limit: FADED_LIMIT, status: 'faded' })

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/topics" className="hover:text-neutral-300">← 全部话题</Link>
        <Link href="/days" className="hover:text-neutral-300">每日归档</Link>
        <Link href="/" className="hover:text-neutral-300">回看板</Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">已退场话题</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {topics.length} 个 · 超过 fade_after_hours（默认 72 小时）没有再被任何源报道的话题会退场
        </p>
      </header>

      {topics.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          目前没有退场话题。热度衰减后它们会自然出现在这里，不需要手动清理。
        </p>
      ) : (
        <ul className="divide-y divide-neutral-900">
          {topics.map((topic) => (
            <li key={topic.id} className="py-3">
              <Link
                href={'/topics/' + topic.id}
                className="text-sm font-medium text-neutral-100 hover:text-white"
              >
                {topic.canonicalTitle}
              </Link>
              <p className="mt-1 text-xs text-neutral-600">
                <span className="tabular">{topic.platformCount} 个平台</span>
                <span aria-hidden="true"> · </span>
                <span className="tabular">
                  最后出现 {new Date(topic.lastSeenAt * 1000).toLocaleString('zh-CN', { hour12: false })}
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
