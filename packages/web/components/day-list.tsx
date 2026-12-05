import Link from 'next/link'

import { DAYS_PAGE_SIZE, daysPageHref } from '../src/static-pages'
import { groupByMonth } from '../src/months'
import { Pager } from './pager'

export interface TopicDayRow {
  readonly day: string
  readonly topicCount: number
}

export function DayList({
  allDays,
  page,
}: {

  allDays: readonly TopicDayRow[]
  page: number
}) {
  const totalDays = allDays.length
  const totalTopics = allDays.reduce((sum, entry) => sum + entry.topicCount, 0)
  const totalPages = Math.max(1, Math.ceil(totalDays / DAYS_PAGE_SIZE))
  const days = allDays.slice((page - 1) * DAYS_PAGE_SIZE, page * DAYS_PAGE_SIZE)
  const months = groupByMonth(days, (entry) => entry.day.slice(0, 7))

  return (
    <>
      <p className="mb-4 text-xs text-neutral-500">
        共 {totalDays} 天 / {totalTopics} 个话题（含已退场） · 每页 {DAYS_PAGE_SIZE} 天
      </p>

      {days.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有话题。跑一次 <code className="text-neutral-400">pnpm hotlens run</code> 就有了。
        </p>
      ) : (
        <div className="space-y-8">
          {months.map(({ month, items: group }) => (
            <section key={month}>
              <h2 className="mb-2 flex items-baseline gap-2 border-b border-neutral-900 pb-1 text-xs text-neutral-500">
                <span className="tabular text-neutral-300">{month}</span>
                <span>
                  {group.length} 天 /{' '}
                  {group.reduce((sum, item) => sum + item.topicCount, 0)} 个话题
                </span>
              </h2>
              <ul className="divide-y divide-neutral-900">
                {group.map((entry) => (
                  <li key={entry.day} className="py-3">
                    <Link
                      href={'/days/' + entry.day}
                      className="tabular text-sm text-neutral-200 hover:text-white"
                    >
                      {entry.day}
                    </Link>
                    <span className="ml-3 text-xs text-neutral-600">
                      {entry.topicCount} 个话题
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Pager page={page} totalPages={totalPages} hrefFor={daysPageHref} />
    </>
  )
}
