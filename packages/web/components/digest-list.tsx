import Link from 'next/link'

import { countStringArray } from '@hotlens/util'

import { groupByMonth, monthKeyOf } from '../src/months'
import { Pager } from './pager'

export interface DigestRow {
  readonly id: number
  readonly window: string
  readonly startedAt: number
  readonly endedAt: number

  readonly topicIds: string
  readonly pushedTo: string | null
}

export const DIGEST_PAGE_SIZE = 20

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

function windowLabel(window: string): string {
  return window === 'weekly' ? '周报' : '日报'
}

export function DigestList({
  items,
  page,
  total,
  newCounts,
  showPager = true,
}: {
  items: readonly DigestRow[]
  page: number
  total: number

  newCounts?: ReadonlyMap<number, number>

  showPager?: boolean
}) {
  const totalPages = Math.max(1, Math.ceil(total / DIGEST_PAGE_SIZE))
  const groups = groupByMonth(items, (digest) => monthKeyOf(digest.endedAt))

  return (
    <>
      <div className="space-y-8">
        {groups.map((group) => (
          <section key={group.month}>
            <h2 className="mb-2 flex items-baseline gap-2 border-b border-neutral-900 pb-1 text-xs text-neutral-500">
              <span className="tabular text-neutral-300">{group.month}</span>
              <span>本页 {group.items.length} 份</span>
            </h2>
            <ul className="divide-y divide-neutral-900">
              {group.items.map((digest) => {
                const topics = countStringArray(digest.topicIds)
                const delivered =
                  digest.pushedTo !== null && digest.pushedTo !== '' ? digest.pushedTo : null

                return (
                  <li key={digest.id} className="py-3">
                    <Link
                      href={'/digests/' + String(digest.id)}
                      className="text-sm font-medium text-neutral-200 hover:text-white"
                    >
                      {windowLabel(digest.window)} · {new Date(digest.endedAt * 1000).toLocaleDateString('zh-CN')}
                    </Link>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
                      <span className="tabular">#{digest.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular">{topics} 个话题</span>
                      {(newCounts?.get(digest.id) ?? 0) > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular">{newCounts?.get(digest.id)} 个新出现</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span className="tabular">
                        {formatTime(digest.startedAt)} → {formatTime(digest.endedAt)}
                      </span>
                      {delivered !== null ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600">已推送 {delivered}</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>未推送</span>
                        </>
                      )}
                    </p>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      {showPager ? <Pager page={page} totalPages={totalPages} hrefFor={(page) => (page <= 1 ? '/digests' : '/digests/archive/' + String(page))} /> : null}
    </>
  )
}
