import Link from 'next/link'
import type { Metadata } from 'next'

import { countSources, listSourceContribution, listSources } from '@hotlens/database'

import { getDatabase } from '../../src/db'

export const metadata: Metadata = {
  title: '来源',
  description: '按来源浏览：每个源抓了多少条、参与了多少话题、能不能单独订阅。',
  alternates: { types: { 'application/rss+xml': '/feed.xml' } },
}

export default function SourcesPage() {
  const database = getDatabase()

  const contributions = listSourceContribution(database, Number.POSITIVE_INFINITY)
  const sources = listSources(database)

  const total = countSources(database)
  const metaById = new Map(sources.map((source) => [source.id, source]))

  return (
    <main className="pt-10">
      <h1 className="text-xl font-semibold tracking-tight">来源</h1>
      <p className="mt-1 text-sm text-neutral-400">
        共 {total} 个源。
        {' '}条目多不等于贡献大：转载多、标题雷同的源条目很多，却几乎不新增事件。
      </p>

      {contributions.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">还没有源。先跑 pnpm seed 再跑一次 pnpm hotlens run。</p>
      ) : (
        <ul className="mt-6 divide-y divide-neutral-900">
          {contributions.map((row) => {
            const meta = metaById.get(row.sourceId)
            return (
              <li key={row.sourceId} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <div>
                  <Link
                    href={'/source/' + encodeURIComponent(row.sourceId)}
                    className="text-sm font-medium text-neutral-100 hover:text-white"
                  >
                    {row.sourceName}
                  </Link>
                  {meta === undefined || meta.enabled ? null : (
                    <span className="ml-2 rounded border border-neutral-800 px-1.5 py-0.5 text-[11px] text-neutral-500">
                      已停用
                    </span>
                  )}
                  <p className="mt-1 text-xs text-neutral-600">
                    {meta === undefined ? null : (
                      <>
                        <Link href={'/category/' + meta.category} className="hover:text-neutral-400">
                          {meta.category}
                        </Link>
                        <span aria-hidden="true"> · </span>
                      </>
                    )}
                    <span className="tabular">{row.itemCount} 条条目</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular">{row.topicCount} 个话题</span>
                  </p>
                </div>
                {row.itemCount > 0 ? (
                  <a
                    href={'/source/' + encodeURIComponent(row.sourceId) + '/feed.xml'}
                    className="text-xs text-neutral-500 underline hover:text-neutral-200"
                  >
                    订阅
                  </a>
                ) : (
                  <span className="text-xs text-neutral-700">暂时没有订阅地址</span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <nav className="mt-8 flex gap-4 border-t border-neutral-900 pt-4 text-xs text-neutral-500">
        <Link href="/categories" className="hover:text-neutral-300">按分类浏览</Link>
        <Link href="/tags" className="hover:text-neutral-300">按标签浏览</Link>
        <Link href="/health" className="hover:text-neutral-300">源健康度</Link>
      </nav>
    </main>
  )
}
