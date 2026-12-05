import Link from 'next/link'

import { Pager } from './pager'

export const TOPIC_PAGE_SIZE = 50

export interface TopicIndexRow {
  readonly id: string
  readonly title: string
  readonly platformCount: number
  readonly heat: number
  readonly score: number

  readonly ageLabel: string
}

export function formatAge(unixSeconds: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - unixSeconds) / 60))
  if (minutes < 60) return String(minutes) + ' 分钟前'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return String(hours) + ' 小时前'
  return String(Math.round(hours / 24)) + ' 天前'
}

export function TopicIndex({
  rows,
  page,
  total,
}: {
  rows: readonly TopicIndexRow[]
  page: number
  total: number
}) {
  const totalPages = Math.max(1, Math.ceil(total / TOPIC_PAGE_SIZE))

  return (
    <>
      <ol className="divide-y divide-neutral-900">
        {rows.map((row) => (
          <li key={row.id} className="py-3">
            <Link href={'/topics/' + row.id} className="group block">
              <h2 className="text-sm font-medium leading-snug text-neutral-200 group-hover:text-white">
                {row.title}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
                <span className="tabular text-neutral-500">{row.platformCount} 个平台</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">归一化热度 {row.heat.toFixed(1)}</span>
                <span aria-hidden="true">·</span>
                <span>{row.ageLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">score {row.score.toFixed(2)}</span>
              </p>
            </Link>
          </li>
        ))}
      </ol>

      <Pager
        page={page}
        totalPages={totalPages}
        hrefFor={(page) => (page <= 1 ? '/topics' : '/topics/page/' + String(page))}
        newerLabel="← 上一页"
        olderLabel="下一页 →"
      />
    </>
  )
}
