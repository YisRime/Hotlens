import type { Metadata } from 'next'
import Link from 'next/link'

import { countDigests, countNewTopicsByDigest, listDigests } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { DIGEST_PAGE_SIZE } from '../../components/digest-list'
import { DigestFilter } from '../../components/digest-filter'

export const metadata: Metadata = {
  title: '日报归档',
  description: '每天一份的日报，可回看历史。',
  alternates: { types: { 'application/rss+xml': '/digests/feed.xml' } },
}

export default function DigestsPage() {
  const database = getDatabase()
  const total = countDigests(database)
  const digests = listDigests(database, DIGEST_PAGE_SIZE, 0)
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
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">日报归档</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {total} 份 · 每页 {DIGEST_PAGE_SIZE} 份 · 用{' '}
          <code className="text-neutral-400">pnpm hotlens digest</code> 生成新的
          {' · '}
          <a href="/digests/feed.xml" className="text-neutral-400 hover:text-neutral-200">
            订阅日报 RSS
          </a>
          {' · '}
          <Link href="/digests/weekly" className="text-neutral-400 hover:text-neutral-200">
            只看周报
          </Link>
          {' · '}
          <Link href="/my-digest" className="text-neutral-400 hover:text-neutral-200">
            我的日报
          </Link>
        </p>
      </header>

      {total === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有生成过日报。跑一次{' '}
          <code className="text-neutral-400">pnpm hotlens digest --today</code> 就会出现在这里。
        </p>
      ) : (
        <DigestFilter
          digests={digests}
          total={total}
          newCounts={countNewTopicsByDigest(database, digests)}
        />
      )}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        点标题看单份全文
      </footer>
    </main>
  )
}
