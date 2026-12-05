import { renderRssFeed, toRfc822 } from '@hotlens/core'

import { getDatabase } from '../../../../src/db'
import { findCollection, listCollections } from '../../../../src/collections'
import { siteUrl } from '../../../../src/site-url'

export const dynamic = 'force-static'
export const dynamicParams = false

const FEED_LIMIT = 50

export function generateStaticParams(): { slug: string }[] {
  const collections = listCollections(getDatabase())
  return collections.length === 0 ? [{ slug: '_none' }] : collections.map((collection) => ({ slug: collection.slug }))
}

export async function GET(_request: Request, props: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await props.params
  const collection = findCollection(listCollections(getDatabase()), slug)
  if (collection === undefined) {
    return new Response('not found', { status: 404 })
  }
  const topics = collection.topics.slice(0, FEED_LIMIT)
  const xml = renderRssFeed({
    title: 'HotLens · 专题 ' + collection.name,
    link: siteUrl() + '/collections/' + slug,
    description: collection.description,
    lastBuildDate: toRfc822(topics[0]?.lastSeenAt ?? 0),
    items: topics.map((topic) => ({
      title: topic.title,
      link: siteUrl() + '/topics/' + topic.id,
      description: collection.name + ' · 分数 ' + topic.score.toFixed(2),
      pubDate: toRfc822(topic.lastSeenAt),
      guid: 'hotlens-collection-' + slug + '-' + topic.id,
      tags: [collection.name],
      platforms: [collection.name],
    })),
  })
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
