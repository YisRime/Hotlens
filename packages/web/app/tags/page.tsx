import type { Metadata } from 'next'
import Link from 'next/link'

import { listTagCounts } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { PersonalizationButtons } from '../../components/personalization-buttons'

export const metadata: Metadata = {
  title: '标签浏览',
  description: '按适配器给出的标签浏览全库条目。',
}

export default function TagsPage() {
  const tags = listTagCounts(getDatabase())
  const total = tags.reduce((sum, entry) => sum + entry.count, 0)
  const max = tags.reduce((peak, entry) => Math.max(peak, entry.count), 0)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/topics" className="hover:text-neutral-300">
          全部话题
        </Link>
        <Link href="/search" className="hover:text-neutral-300">
          搜索
        </Link>
        <Link href="/collections" className="hover:text-neutral-300">
          专题
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">标签浏览</h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {tags.length} 个标签 / {total} 次标注 · 点标签看对应条目
        </p>
      </header>

      {tags.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有标签。跑一次 <code className="text-neutral-400">pnpm hotlens run</code> 就有了。
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {tags.map((entry) => (
            <li key={entry.tag}>
              <Link
                href={'/search?tag=' + encodeURIComponent(entry.tag)}
                className="flex items-baseline gap-2 rounded-md border border-neutral-800 px-3 py-1.5 text-sm text-neutral-300 hover:border-neutral-600 hover:text-white"
                title={entry.count + ' 条'}
              >
                <span>{entry.tag}</span>
                <span className="tabular text-xs text-neutral-600">{entry.count}</span>
              </Link>
              { }
              <a
                href={'/tags/' + encodeURIComponent(entry.tag) + '/feed.xml'}
                className="ml-1 text-xs text-neutral-600 hover:text-neutral-300"
                title={'只订阅「' + entry.tag + '」'}
              >
                RSS
              </a>
              <span className="ml-1 inline-flex align-middle">
                <PersonalizationButtons dimension="tag" id={entry.tag} name={entry.tag} compact />
              </span>
            </li>
          ))}
        </ul>
      )}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        标签来自各源适配器（语言、类型、安全等级）· 同一标签在多个源之间通用
        {max > 0 ? ' · 最多的是 ' + String(max) + ' 条' : ''}
      </footer>
    </main>
  )
}
