import Link from 'next/link'
import { notFound } from 'next/navigation'

import { countStreamItems, listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { STREAM_PAGE_SIZE, StreamList } from '../../../../components/stream-list'
import { pageParamsFromTotal, resolvePageNumber } from '../../../../src/static-pages'

export const dynamicParams = false

export function generateStaticParams(): { page: string }[] {
  return pageParamsFromTotal(countStreamItems(getDatabase()), STREAM_PAGE_SIZE)
}

export default async function StreamArchivePage(props: { params: Promise<{ page: string }> }) {
  const { page: rawPage } = await props.params
  const database = getDatabase()
  const total = countStreamItems(database)
  const page = resolvePageNumber(rawPage, total, STREAM_PAGE_SIZE)
  if (page === null) {
    notFound()
  }

  const items = listStreamItems(database, {
    limit: STREAM_PAGE_SIZE,
    offset: (page - 1) * STREAM_PAGE_SIZE,
  })

  return (
    <main className="pt-10">
      <nav className="mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/stream" className="hover:text-neutral-300">
          ← 综合流
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">综合流 · 第 {page} 页</h1>
        <p className="mt-1 text-xs text-neutral-500">
          全部 {total} 条原文 · 每页 {STREAM_PAGE_SIZE} 条 · 未去重
        </p>
      </header>

      <StreamList items={items} page={page} total={total} />
    </main>
  )
}
