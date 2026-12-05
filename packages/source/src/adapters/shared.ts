import type { Item, RawItem } from '@hotlens/util'

import type { NormalizeContext } from '../types'

export function toItem(raw: RawItem, ctx: NormalizeContext): Item {
  return {
    sourceId: raw.sourceId,
    externalId: raw.externalId ?? raw.url,
    title: raw.title,
    url: raw.url,
    urlRaw: raw.url,
    summary: raw.summary,
    publishedAt: raw.publishedAt ?? ctx.now,
    fetchedAt: ctx.now,
    metrics: raw.metrics,
    tags: raw.tags,
    attachments: raw.attachments,
  }
}
