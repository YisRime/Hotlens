import { err, ok, type RawItem } from '@hotlens/util'

import { fetchText } from '../fetcher'
import type { SourceAdapter } from '../types'
import { parseFeedXml } from './sspai-feed'
import { toItem } from './shared'

export function createFeedAdapter(id: string): SourceAdapter {
  return {
    id,
    kind: 'rss',

    async fetch(ctx) {
      const xml = await fetchText(ctx.url, { userAgent: ctx.userAgent, timeoutMs: ctx.timeoutMs })
      if (!xml.ok) {
        return err(xml.code, xml.message)
      }

      const raws = parseFeedXml(ctx.sourceId, xml.data)
      if (raws.length === 0) {
        return err('parse_error', 'RSS/Atom 里解析不出任何 item/entry')
      }
      return ok(raws)
    },

    normalize(raw: RawItem, ctx) {
      return toItem(raw, ctx)
    },
  }
}

export const sspaiFeedAdapter: SourceAdapter = createFeedAdapter('sspai-feed')

export const solidotFeedAdapter: SourceAdapter = createFeedAdapter('solidot-feed')

export const ithomeFeedAdapter: SourceAdapter = createFeedAdapter('ithome-feed')

export const ruanyfWeeklyAdapter: SourceAdapter = createFeedAdapter('ruanyf-weekly')

export const producthuntFeedAdapter: SourceAdapter = createFeedAdapter('producthunt-feed')

export const arxivAdapter: SourceAdapter = createFeedAdapter('arxiv-cs-ai')

export const infoqAdapter: SourceAdapter = createFeedAdapter('infoq-cn-feed')

export const oschinaAdapter: SourceAdapter = createFeedAdapter('oschina-news-feed')

export const devtoAdapter: SourceAdapter = createFeedAdapter('devto-feed')

export const techcrunchAdapter: SourceAdapter = createFeedAdapter('techcrunch-feed')

export const kr36FeedAdapter: SourceAdapter = createFeedAdapter('kr36-feed')
