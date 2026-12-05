import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listStreamItems, listTagCounts } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { siteUrl } from '../../../../src/site-url'

const TAG_FEED_LIMIT = 40

export const dynamic = 'force-static'

export const dynamicParams = false

export function generateStaticParams(): { tag: string }[] {
  const tags = listTagCounts(getDatabase())

  if (tags.length === 0) return [{ tag: '_none' }]
  return tags.map((entry) => ({ tag: entry.tag }))
}

export async function GET(
  _request: Request,
  props: { params: Promise<{ tag: string }> },
): Promise<Response> {
  const { tag } = await props.params
  const decoded = decodeURIComponent(tag)
  const items = listStreamItems(getDatabase(), { limit: TAG_FEED_LIMIT, tag: decoded })

  const xml = renderRssFeed({
    title: 'HotLens · 标签 ' + decoded,
    link: siteUrl() + '/tags',
    description: '带「' + decoded + '」标签的条目。',
    lastBuildDate: toRfc822(items[0]?.fetchedAt ?? 0),
    items: items.map((item) => ({
      title: item.title,
      link: item.url,
      description: item.sourceName + (item.summary === null ? '' : '：' + item.summary),
      pubDate: toRfc822(item.publishedAt ?? item.fetchedAt),
      guid: 'hotlens-tag-' + item.id,
      platforms: [item.sourceName],

          tags: item.tags,
    })),
  })

  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
