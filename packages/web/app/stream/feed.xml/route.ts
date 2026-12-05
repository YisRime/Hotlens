import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../src/db'
import { siteUrl } from '../../../src/site-url'

const STREAM_FEED_LIMIT = 60

export const dynamic = 'force-static'

export function GET(): Response {
  const items = listStreamItems(getDatabase(), { limit: STREAM_FEED_LIMIT })

  const xml = renderRssFeed({
    title: 'HotLens · 综合流',
    link: siteUrl() + '/stream',
    description: '未经去重的全部原文，按发布时间倒序。',
    lastBuildDate: toRfc822(items[0]?.fetchedAt ?? 0),
    items: items.map((item) => ({
      title: item.title,
      link: item.url,

      description: item.sourceName + (item.summary === null ? '' : '：' + item.summary),
      pubDate: toRfc822(item.publishedAt ?? item.fetchedAt),
      guid: 'hotlens-stream-' + item.id,
      platforms: [item.sourceName],

          tags: item.tags,
    })),
  })

  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
