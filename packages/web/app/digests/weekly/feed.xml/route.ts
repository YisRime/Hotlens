import { renderRssFeed, toRfc822 } from '@hotlens/core'
import { listDigestsByWindow } from '@hotlens/database'

import { getDatabase } from '../../../../src/db'
import { plainSummary, windowLabel } from '../../../../src/digest-summary'
import { siteUrl } from '../../../../src/site-url'

const WEEKLY_FEED_LIMIT = 20

export const dynamic = 'force-static'

export function GET(): Response {
  const digests = listDigestsByWindow(getDatabase(), 'weekly', WEEKLY_FEED_LIMIT)

  const xml = renderRssFeed({
    title: 'HotLens · 周报',
    link: siteUrl() + '/digests/weekly',
    description: '自托管资讯聚合器的每周汇总：本周跨平台话题。',
    lastBuildDate: toRfc822(digests[0]?.endedAt ?? 0),
    items: digests.map((digest) => ({
      title:
        windowLabel(digest.window) + ' ' +
        new Date(digest.endedAt * 1000).toLocaleDateString('zh-CN'),
      link: siteUrl() + '/digests/' + String(digest.id),
      description: plainSummary(digest.markdown),
      pubDate: toRfc822(digest.endedAt),
      guid: 'hotlens-weekly-' + String(digest.id),
      platforms: [],
    })),
  })

  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
