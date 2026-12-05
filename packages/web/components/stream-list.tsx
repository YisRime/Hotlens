import Link from 'next/link'

import { ItemReadLink } from './item-read-link'
import { Pager } from './pager'

export const STREAM_PAGE_SIZE = 60

export interface StreamRow {
  readonly id: string
  readonly title: string
  readonly url: string
  readonly sourceName: string
  readonly publishedAt: number | null
  readonly fetchedAt: number

  readonly topicId: string | null

  readonly tags?: readonly string[]
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export function StreamList({
  items,
  page,
  total,
}: {
  items: readonly StreamRow[]
  page: number
  total: number
}) {
  const totalPages = Math.max(1, Math.ceil(total / STREAM_PAGE_SIZE))

  return (
    <>
      <ul className="divide-y divide-neutral-900">
        {items.map((item) => (
          <li key={item.id} className="py-3">
            <ItemReadLink
              itemId={item.id}
              href={item.url}
              className="text-sm leading-snug text-neutral-200 hover:text-white"
            >
              {item.title}
            </ItemReadLink>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
              <span className="text-neutral-500">{item.sourceName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular">{formatTime(item.publishedAt ?? item.fetchedAt)}</span>
              {item.topicId !== null ? (
                <>
                  <span aria-hidden="true">·</span>
                  <Link
                    href={'/topics/' + item.topicId}
                    className="text-emerald-500 hover:text-emerald-400"
                  >
                    已归入话题
                  </Link>
                </>
              ) : null}
              {(item.tags ?? []).map((tag) => (
                <Link
                  key={tag}
                  href={'/search?tag=' + encodeURIComponent(tag)}
                  className="rounded border border-neutral-800 px-1.5 py-0.5 text-neutral-500 hover:border-neutral-600 hover:text-neutral-300"
                >
                  {tag}
                </Link>
              ))}
            </p>
          </li>
        ))}
      </ul>

      <Pager page={page} totalPages={totalPages} hrefFor={(page) => (page <= 1 ? '/stream' : '/stream/page/' + String(page))} />
    </>
  )
}
