import type { Metadata } from 'next'
import Link from 'next/link'

import { countDigestsByWindow, countNewTopicsByDigest, listDigestsByWindow } from '@hotlens/database'

import { getDatabase } from '../../../src/db'
import { DigestList } from '../../../components/digest-list'

export const metadata: Metadata = {
  title: '周报归档',
  description: '每周一份的汇总，可回看历史。',
}

const WEEKLY_LIMIT = 100

export default function WeeklyDigestsPage() {
  const database = getDatabase()
  const total = countDigestsByWindow(database, 'weekly')
  const digests = listDigestsByWindow(database, 'weekly', WEEKLY_LIMIT)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/digests" className="hover:text-neutral-300">
          ← 全部归档
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">周报归档</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {total} 份 · 每周日由 CI 生成 · 最多显示最近 {WEEKLY_LIMIT} 份
          {' · '}
          <a href="/digests/weekly/feed.xml" className="text-neutral-400 hover:text-neutral-200">
            订阅周报 RSS
          </a>
        </p>
      </header>

      {digests.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有生成过周报。跑一次 <code className="text-neutral-400">pnpm hotlens digest --week</code> 就会出现。
        </p>
      ) : (
        <DigestList
          items={digests}
          page={1}
          total={digests.length}
          newCounts={countNewTopicsByDigest(database, digests)}
        />
      )}
    </main>
  )
}
