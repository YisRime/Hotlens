import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { getDatabase } from '../../../src/db'
import {
  COLLECTION_PAGE_SIZE,
  findCollection,
  listCollections,
  collectionPageHref,
} from '../../../src/collections'
import { Pager } from '../../../components/pager'

export const dynamicParams = false

export function generateStaticParams(): { slug: string }[] {
  const collections = listCollections(getDatabase())
  return collections.length === 0 ? [{ slug: '_none' }] : collections.map((collection) => ({ slug: collection.slug }))
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params
  const collection = findCollection(listCollections(getDatabase()), slug)
  if (collection === undefined) return { title: '专题' }
  return {
    title: collection.name,
    description: collection.description,
    alternates: { types: { 'application/rss+xml': '/collections/' + slug + '/feed.xml' } },
  }
}

function formatAge(unixSeconds: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - unixSeconds) / 60))
  if (minutes < 60) return String(minutes) + ' 分钟前'
  const hours = Math.round(minutes / 60)
  return hours < 24 ? String(hours) + ' 小时前' : String(Math.round(hours / 24)) + ' 天前'
}

export default async function CollectionPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params
  const collection = findCollection(listCollections(getDatabase()), slug)
  if (collection === undefined) notFound()
  const total = collection.topics.length
  const topics = collection.topics.slice(0, COLLECTION_PAGE_SIZE)
  const now = Math.floor(Date.now() / 1000)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/collections" className="hover:text-neutral-300">← 专题</Link>
        <Link href="/" className="hover:text-neutral-300">话题视图</Link>
        <a href={'/collections/' + slug + '/feed.xml'} className="hover:text-neutral-300">RSS</a>
      </nav>
      <header className="mb-4 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">{collection.name}</h1>
        <p className="mt-1 text-xs text-neutral-500">{collection.description} · 共 {total} 个话题 · 每页 {COLLECTION_PAGE_SIZE} 个</p>
        <p className="mt-1 text-xs text-neutral-600">关键词：{collection.keywords.join(' / ')}</p>
      </header>
      <ol className="divide-y divide-neutral-900">
        {topics.map((topic) => (
          <li key={topic.id} className="py-3">
            <Link href={'/topics/' + topic.id} className="text-sm font-medium text-neutral-200 hover:text-white">
              {topic.title}
            </Link>
            <p className="mt-1 text-xs text-neutral-600">
              {formatAge(topic.lastSeenAt, now)} · 分数 {topic.score.toFixed(2)}
            </p>
          </li>
        ))}
      </ol>
      <Pager page={1} totalPages={Math.max(1, Math.ceil(total / COLLECTION_PAGE_SIZE))} hrefFor={(page) => collectionPageHref(slug, page)} />
    </main>
  )
}
