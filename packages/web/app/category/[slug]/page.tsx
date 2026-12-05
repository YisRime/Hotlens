import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { listCategories, listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const CATEGORY_LIMIT = 100

export const dynamicParams = false

export function generateStaticParams(): { slug: string }[] {

  if (listCategories(getDatabase()).length === 0) return [{ slug: '_none' }]
  return listCategories(getDatabase()).map((category) => ({ slug: category.slug }))
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await props.params
  return {
    title: slug,
    description: '「' + slug + '」分类下的全部条目。',
    alternates: { types: { 'application/rss+xml': '/category/' + slug + '/feed.xml' } },
  }
}

export default async function CategoryPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params
  const database = getDatabase()

  const categories = listCategories(database)
  const current = categories.find((category) => category.slug === slug)
  if (current === undefined) notFound()

  const items = listStreamItems(database, { limit: CATEGORY_LIMIT, category: slug })

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
        <Link href="/health" className="hover:text-neutral-300">
          源健康度
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">{slug}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {current.sourceCount} 个源 · {current.itemCount} 条 · 展示最近 {items.length} 条
        </p>
      </header>

      <nav className="mb-6 flex flex-wrap gap-2 text-xs">
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={'/category/' + category.slug}
            className={
              category.slug === slug
                ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
            }
          >
            {category.slug}
            <span className="ml-1 text-neutral-700">{category.itemCount}</span>
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          这个分类下还没有条目。先跑一轮 <code className="text-neutral-400">pnpm hotlens run</code>。
        </p>
      ) : (
        <ul className="divide-y divide-neutral-900">
          {items.map((item) => (
            <li key={item.id} className="py-3">
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-sm leading-snug text-neutral-200 hover:text-white"
              >
                {item.title}
              </a>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                <span className="text-neutral-500">{item.sourceName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">{formatTime(item.publishedAt ?? item.fetchedAt)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        订阅这个分类：
        <a
          href={'/category/' + slug + '/feed.xml'}
          className="rounded border border-neutral-800 px-2 py-0.5 text-neutral-300 hover:border-neutral-600 hover:text-white"
        >
          RSS
        </a>
        <span className="ml-2 font-mono text-neutral-700">/category/{slug}/feed.xml</span>
      </footer>
    </main>
  )
}
