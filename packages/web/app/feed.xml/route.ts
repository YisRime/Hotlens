import { listBoardTopics, listSources } from '@hotlens/database'
import { renderRssFeed, toRfc822 } from '@hotlens/core'

import { getDatabase } from '../../src/db'
import { siteUrl } from '../../src/site-url'

function uniqueSourceIds(topic: {
  readonly members: readonly { readonly sourceId: string }[]
}): string[] {
  return [...new Set(topic.members.map((member) => member.sourceId))]
}

const FEED_ITEM_LIMIT = 50

export const dynamic = 'force-static'

export function GET(): Response {
  const database = getDatabase()
  const topics = listBoardTopics(database, { limit: FEED_ITEM_LIMIT })
  const lastBuildDate = topics[0]?.lastSeenAt ?? 0
  const sourceNameById = new Map(
    listSources(database).map((source) => [source.id, source.name] as const),
  )

  const xml = renderRssFeed({
    title: 'HotLens · 热镜',
    link: siteUrl(),
    description: '自托管的资讯与热榜聚合器：同一事件跨平台只出现一次。',
    lastBuildDate: toRfc822(lastBuildDate),
    items: topics.map((topic) => ({
      title: topic.canonicalTitle,
      link: topic.canonicalUrl,

      description:
        topic.platformCount +
        ' 个平台在讨论：' +
        uniqueSourceIds(topic)
          .map((id) => sourceNameById.get(id) ?? id)
          .join('、'),
      pubDate: toRfc822(topic.lastSeenAt),
      guid: topic.canonicalUrl,
      platforms: uniqueSourceIds(topic).map((id) => sourceNameById.get(id) ?? id),
    })),
  })

  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  })
}
