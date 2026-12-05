import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listDigests } from '@hotlens/database'

import { getDatabase } from '../../../src/db'
import { plainSummary, windowLabel } from '../../../src/digest-summary'
import { siteUrl } from '../../../src/site-url'

const DIGEST_FEED_LIMIT = 20

export const dynamic = 'force-static'

export function GET(): Response {
  const digests = listDigests(getDatabase(), DIGEST_FEED_LIMIT)

  const xml = renderRssFeed({
    title: 'HotLens · 日报',
    link: siteUrl() + '/digests',
    description: '自托管资讯聚合器的每日简报：跨平台话题 + 各站头条。',
    lastBuildDate: toRfc822(digests[0]?.endedAt ?? 0),
    items: digests.map((digest) => ({
      title:
        windowLabel(digest.window) + ' ' +
        new Date(digest.endedAt * 1000).toLocaleDateString('zh-CN'),
      link: siteUrl() + '/digests/' + String(digest.id),
      description: plainSummary(digest.markdown),
      pubDate: toRfc822(digest.endedAt),
      guid: 'hotlens-digest-' + String(digest.id),
      platforms: [],
    })),
  })

  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  })
}
