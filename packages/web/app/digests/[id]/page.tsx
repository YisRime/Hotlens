import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createElement } from 'react'

import { countNewTopics, renderDigestHtml } from '@hotlens/core'
import { parseStringArray } from '@hotlens/util'

import { DigestActions } from '../../../components/digest-actions'
import { getDigestById, listDigests, listTopicFirstSeen } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const DIGEST_ROUTE_LIMIT = 100

function windowLabel(window: string): string {
  return window === 'weekly' ? '周报' : '日报'
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export const dynamicParams = false

export function generateStaticParams(): { id: string }[] {

  const digests = listDigests(getDatabase(), DIGEST_ROUTE_LIMIT)
  if (digests.length === 0) {
    return [{ id: '_empty' }]
  }
  return digests.map((digest) => ({ id: String(digest.id) }))
}

export default async function DigestDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const numericId = Number.parseInt(id, 10)

  if (!Number.isInteger(numericId)) {
    notFound()
  }

  const database = getDatabase()
  const digest = getDigestById(database, numericId)

  const topicIds = digest === undefined ? [] : parseStringArray(digest.topicIds)
  const firstSeen = digest === undefined ? [] : listTopicFirstSeen(database, topicIds)
  const newCount =
    digest === undefined ? 0 : countNewTopics(firstSeen.map((row) => row.firstSeenAt), digest.startedAt)
  if (digest === undefined) {
    notFound()
  }

  const all = listDigests(database, DIGEST_ROUTE_LIMIT)
  const index = all.findIndex((candidate) => candidate.id === numericId)
  const newer = index > 0 ? all[index - 1] : undefined
  const older = index >= 0 && index + 1 < all.length ? all[index + 1] : undefined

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

      <header className="mb-6 flex flex-wrap items-baseline gap-x-3 border-b border-neutral-800 pb-3 text-xs text-neutral-500">
        <p className="text-xs text-neutral-500">
          本期 {topicIds.length} 个话题 · 其中 <span className="tabular text-neutral-300">{newCount}</span> 个新出现
          <span className="ml-1 text-neutral-600" title="首次出现时间不早于本期窗口起点">?</span>
        </p>
        <h1 className="text-lg font-semibold text-neutral-100">
          {windowLabel(digest.window)} #{digest.id}
        </h1>
        <span className="tabular">
          {formatTime(digest.startedAt)} → {formatTime(digest.endedAt)}
        </span>
        {digest.pushedTo !== null && digest.pushedTo !== '' ? (
          <span className="text-emerald-600">已推送 {digest.pushedTo}</span>
        ) : null}
      </header>

      <DigestActions markdown={digest.markdown} digestId={digest.id} />

      {createElement('div', {
        className: 'digest-markdown text-sm leading-relaxed text-neutral-300',
        dangerouslySetInnerHTML: { __html: renderDigestHtml(digest.markdown, { headingOffset: 1 }) },
      })}

      <nav className="mt-8 flex items-center justify-between border-t border-neutral-900 pt-4 text-xs">
        {older === undefined ? (
          <span />
        ) : (
          <Link href={'/digests/' + String(older.id)} className="text-neutral-400 hover:text-white">
            ← 更早 #{older.id}
          </Link>
        )}
        <Link href="/digests" className="text-neutral-600 hover:text-neutral-300">
          日报归档
        </Link>
        {newer === undefined ? (
          <span />
        ) : (
          <Link href={'/digests/' + String(newer.id)} className="text-neutral-400 hover:text-white">
            更新 #{newer.id} →
          </Link>
        )}
      </nav>
    </main>
  )
}
