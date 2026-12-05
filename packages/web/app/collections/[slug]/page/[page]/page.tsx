import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { getDatabase } from '../../../../../src/db'
import {
  COLLECTION_PAGE_SIZE,
  collectionPageHref,
  findCollection,
  listCollections,
} from '../../../../../src/collections'
import { resolvePageNumber } from '../../../../../src/static-pages'
import { Pager } from '../../../../../components/pager'

export const dynamicParams = false

export function generateStaticParams(): { slug: string; page: string }[] {
  const params: { slug: string; page: string }[] = []
  for (const collection of listCollections(getDatabase())) {
    const totalPages = Math.ceil(collection.topics.length / COLLECTION_PAGE_SIZE)
    for (let page = 2; page <= totalPages; page += 1) {
      params.push({ slug: collection.slug, page: String(page) })
    }
  }
  return params.length === 0 ? [{ slug: '_none', page: '2' }] : params
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string; page: string }>
}): Promise<Metadata> {
  const { slug, page } = await props.params
  return { title: '专题 ' + slug + ' · 第 ' + page + ' 页' }
}

function formatAge(unixSeconds: number, now: number): string {
  const hours = Math.round(Math.max(0, now - unixSeconds) / 3600)
  return hours < 24 ? String(hours) + ' 小时前' : String(Math.round(hours / 24)) + ' 天前'
}

export default async function CollectionPageN(props: {
  params: Promise<{ slug: string; page: string }>
}) {
  const { slug, page: rawPage } = await props.params
  const collection = findCollection(listCollections(getDatabase()), slug)
  if (collection === undefined) notFound()
  const page = resolvePageNumber(rawPage, collection.topics.length, COLLECTION_PAGE_SIZE)
  if (page === null) notFound()

  const topics = collection.topics.slice(
    (page - 1) * COLLECTION_PAGE_SIZE,
    page * COLLECTION_PAGE_SIZE,
  )
  const now = Math.floor(Date.now() / 1000)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href={'/collections/' + slug} className="hover:text-neutral-300">
          ← {collection.name}
        </Link>
        <Link href="/collections" className="hover:text-neutral-300">
          专题
        </Link>
      </nav>
      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">
          {collection.name} · 第 {page} 页
        </h1>
        <p className="mt-1 text-xs text-neutral-500">
          共 {collection.topics.length} 个话题 · 每页 {COLLECTION_PAGE_SIZE} 个
        </p>
      </header>
      <ol className="divide-y divide-neutral-900">
        {topics.map((topic) => (
          <li key={topic.id} className="py-3">
            <Link
              href={'/topics/' + topic.id}
              className="text-sm font-medium text-neutral-200 hover:text-white"
            >
              {topic.title}
            </Link>
            <p className="mt-1 text-xs text-neutral-600">
              {formatAge(topic.lastSeenAt, now)} · 分数 {topic.score.toFixed(2)}
            </p>
          </li>
        ))}
      </ol>
      <Pager
        page={page}
        totalPages={Math.ceil(collection.topics.length / COLLECTION_PAGE_SIZE)}
        hrefFor={(target) => collectionPageHref(slug, target)}
      />
    </main>
  )
}
