import type { Metadata } from 'next'
import Link from 'next/link'

import { listTopicDays } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { DayList } from '../../components/day-list'

export const metadata: Metadata = {
  title: '每日归档',
  description: '按话题首发日归档，含已退场话题。',
}

export default function DaysPage() {
  const database = getDatabase()
  const allDays = listTopicDays(database)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
        <Link href="/stats" className="hover:text-neutral-300">
          运行统计
        </Link>
        <Link href="/tags" className="hover:text-neutral-300">
          标签
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">每日归档</h1>
        <p className="mt-1 text-xs text-neutral-500">
          按话题首发日分组 · 退场的话题仍留在归档里
        </p>
      </header>

      <DayList allDays={allDays} page={1} />

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        日期按 UTC 分组，与抓取时间一致 · 退场的话题仍留在归档里
      </footer>
    </main>
  )
}
