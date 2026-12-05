import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listSourcesWithCounts, listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { siteUrl } from '../../../../src/site-url'

const FEED_ITEM_LIMIT = 50

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams(): { id: string }[] {

  if (listSourcesWithCounts(getDatabase()).length === 0) return [{ id: '_none' }]
  return listSourcesWithCounts(getDatabase()).map((source) => ({ id: source.id }))
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params
  const database = getDatabase()

  const sources = listSourcesWithCounts(database)
  const current = sources.find((source) => source.id === id)
  const items = listStreamItems(database, { limit: FEED_ITEM_LIMIT, sourceId: id })
  const lastBuildDate = items[0]?.publishedAt ?? 0

  const xml = renderRssFeed({
    title: 'HotLens · ' + (current?.name ?? id),
    link: siteUrl() + '/source/' + id,
    description: (current?.name ?? id) + ' 的最新条目（经 HotLens 抓取与排序）。',
    lastBuildDate: toRfc822(lastBuildDate),
    items: items.map((item) => ({
      title: item.title,
      link: item.url,
      description: item.summary ?? '',
      pubDate: toRfc822(item.publishedAt ?? item.fetchedAt),
      guid: item.url,
      platforms: [item.sourceId],

          tags: item.tags,
    })),
  })

  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  })
}
