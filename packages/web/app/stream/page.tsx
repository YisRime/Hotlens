import type { Metadata } from 'next'
import Link from 'next/link'

import { countStreamItems, listCategories, listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { STREAM_PAGE_SIZE, StreamList } from '../../components/stream-list'

export const metadata: Metadata = {
  title: '综合流',
  description: '抓到的全部原文，未去重，按时间倒序。',
  alternates: { types: { 'application/rss+xml': '/stream/feed.xml' } },
}

export default function StreamPage() {
  const database = getDatabase()
  const items = listStreamItems(database, { limit: STREAM_PAGE_SIZE, offset: 0 })
  const total = countStreamItems(database)
  const categories = listCategories(database)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/health" className="hover:text-neutral-300">
          源健康度
        </Link>
      </nav>

      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">综合流</h1>
        <p className="mt-1 text-xs text-neutral-500">
          全部 {total} 条原文 · 每页 {STREAM_PAGE_SIZE} 条 · 未去重
        </p>
      </header>

      {categories.length > 0 ? (
        <nav className="mb-6 flex flex-wrap gap-2 text-xs" aria-label="按分类浏览">
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={'/category/' + category.slug}
              className="rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300"
            >
              {category.slug}
              <span className="ml-1 text-neutral-700">{category.itemCount}</span>
            </Link>
          ))}
        </nav>
      ) : null}

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有条目。先跑一轮 <code className="text-neutral-400">pnpm hotlens run</code>。
        </p>
      ) : (
        <StreamList items={items} page={1} total={total} />
      )}
    </main>
  )
}
