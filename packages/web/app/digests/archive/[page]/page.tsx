import Link from 'next/link'
import { notFound } from 'next/navigation'

import { countDigests, countNewTopicsByDigest, listDigests } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { DIGEST_PAGE_SIZE, DigestList } from '../../../../components/digest-list'
import { pageParamsFromTotal, resolvePageNumber } from '../../../../src/static-pages'

export const dynamicParams = false

export function generateStaticParams(): { page: string }[] {

  return pageParamsFromTotal(countDigests(getDatabase()), DIGEST_PAGE_SIZE)
}

export default async function DigestArchivePage(props: { params: Promise<{ page: string }> }) {
  const { page: rawPage } = await props.params
  const database = getDatabase()
  const total = countDigests(database)

  const page = resolvePageNumber(rawPage, total, DIGEST_PAGE_SIZE)
  if (page === null) {
    notFound()
  }

  const digests = listDigests(database, DIGEST_PAGE_SIZE, (page - 1) * DIGEST_PAGE_SIZE)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/digests" className="hover:text-neutral-300">
          ← 日报归档
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">日报归档 · 第 {page} 页</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {total} 份 · 每页 {DIGEST_PAGE_SIZE} 份
        </p>
      </header>

      <DigestList
        items={digests}
        page={page}
        total={total}
        newCounts={countNewTopicsByDigest(database, digests)}
      />
    </main>
  )
}
