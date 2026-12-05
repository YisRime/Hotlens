import Link from 'next/link'
import type { Metadata } from 'next'

import { listCategories } from '@hotlens/database'

import { getDatabase } from '../../src/db'

export const metadata: Metadata = {
  title: '分类',
  description: '按分类浏览订阅源与条目，每个分类都能单独订阅。',
  alternates: { types: { 'application/rss+xml': '/feed.xml' } },
}

export default function CategoriesPage() {
  const categories = listCategories(getDatabase())

  return (
    <main className="pt-10">
      <h1 className="text-xl font-semibold tracking-tight">分类</h1>
      <p className="mt-1 text-sm text-neutral-400">
        共 {categories.length} 个分类。分类订阅给的是原文流（未去重），适合安全公告、论文这类本来就不会跨平台重复的源。
      </p>

      {categories.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">还没有分类。跑一次 `pnpm hotlens run` 就有了。</p>
      ) : (
        <ul className="mt-6 divide-y divide-neutral-900">
          {categories.map((category) => (
            <li key={category.slug} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
              <div>
                <Link
                  href={'/category/' + category.slug}
                  className="text-sm font-medium text-neutral-100 hover:text-white"
                >
                  {category.slug}
                </Link>
                <p className="mt-1 text-xs text-neutral-600">
                  <span className="tabular">{category.sourceCount} 个源</span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular">{category.itemCount} 条条目</span>
                  {category.latestItemAt === null ? null : (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular">
                        最近更新 {new Date(category.latestItemAt * 1000).toLocaleString('zh-CN', { hour12: false })}
                      </span>
                    </>
                  )}
                </p>
              </div>
              {category.itemCount === 0 ? (

                <span className="text-xs text-neutral-600">暂时没有条目</span>
              ) : (
                <a
                  href={'/category/' + category.slug + '/feed.xml'}
                  className="text-xs text-neutral-500 underline hover:text-neutral-200"
                >
                  订阅
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
