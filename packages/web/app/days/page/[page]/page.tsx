import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { listTopicDays } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { DAYS_PAGE_SIZE, pageParamsFromTotal, resolvePageNumber } from '../../../../src/static-pages'
import { DayList } from '../../../../components/day-list'

export const dynamicParams = false

export const metadata: Metadata = {
  title: '每日归档',
  description: '按话题首发日归档，含已退场话题。',
}

export function generateStaticParams(): { page: string }[] {
  return pageParamsFromTotal(listTopicDays(getDatabase()).length, DAYS_PAGE_SIZE)
}

export default async function DaysArchivePage(props: { params: Promise<{ page: string }> }) {
  const { page: rawPage } = await props.params
  const database = getDatabase()
  const allDays = listTopicDays(database)

  const page = resolvePageNumber(rawPage, allDays.length, DAYS_PAGE_SIZE)
  if (page === null) {
    notFound()
  }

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
        <h1 className="text-xl font-semibold tracking-tight">每日归档 · 第 {page} 页</h1>
        <p className="mt-1 text-xs text-neutral-500">按话题首发日分组 · 总数见页内说明</p>
      </header>

      <DayList allDays={allDays} page={page} />

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        日期按 UTC 分组，与抓取时间一致 · 退场的话题仍留在归档里
      </footer>
    </main>
  )
}
