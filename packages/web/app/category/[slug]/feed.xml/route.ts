import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listCategories, listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { siteUrl } from '../../../../src/site-url'

const FEED_ITEM_LIMIT = 50

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams(): { slug: string }[] {

  if (listCategories(getDatabase()).length === 0) return [{ slug: '_none' }]
  return listCategories(getDatabase()).map((category) => ({ slug: category.slug }))
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {

  const { slug } = await context.params
  const database = getDatabase()

  const items = listStreamItems(database, { limit: FEED_ITEM_LIMIT, category: slug })
  const lastBuildDate =
    items.find((item) => (item.publishedAt ?? item.fetchedAt) > 0)?.publishedAt ?? 0

  const xml = renderRssFeed({
    title: 'HotLens · ' + slug,
    link: siteUrl() + '/category/' + slug,
    description: '分类「' + slug + '」下的最新条目。',
    lastBuildDate: toRfc822(lastBuildDate),
    items: items.map((item) => ({
      title: item.title,
      link: item.url,
      description: item.summary ?? item.sourceName,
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
