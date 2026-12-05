import type { Metadata } from 'next'
import Link from 'next/link'

import { getDatabase } from '../../src/db'
import { listCollections } from '../../src/collections'

export const metadata: Metadata = {
  title: '专题',
  description: '按题材自动聚合的话题专题：AI、安全与开源。',
}

export default function CollectionsPage() {
  const collections = listCollections(getDatabase())

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">← 话题视图</Link>
        <Link href="/tags" className="hover:text-neutral-300">标签</Link>
        <Link href="/topics" className="hover:text-neutral-300">全部话题</Link>
      </nav>
      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">专题</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {collections.length === 0
            ? '专题需要至少 5 个同题材话题；当前数据还不够。'
            : collections.length + ' 个专题 · 自动聚合，规则见每个专题页的关键词'}
        </p>
      </header>
      {collections.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有足够的同题材话题。跑几轮抓取后再来看。
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {collections.map((collection) => (
            <li key={collection.slug} className="rounded-md border border-neutral-800 p-4">
              <Link
                href={'/collections/' + collection.slug}
                className="text-sm font-medium text-neutral-200 hover:text-white"
              >
                {collection.name}
              </Link>
              <p className="mt-1 text-xs text-neutral-500">{collection.description}</p>
              <p className="mt-2 text-xs text-neutral-600">{collection.topics.length} 个话题 · 关键词 {collection.keywords.join(' / ')}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
