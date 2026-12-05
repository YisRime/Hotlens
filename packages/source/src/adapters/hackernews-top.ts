import { err, ok, type RawItem } from '@hotlens/util'

import { fetchJson, mapLimited } from '../fetcher'
import type { FetchContext, NormalizeContext, SourceAdapter } from '../types'

const DEFAULT_ITEM_LIMIT = 30

const SOURCE_CONCURRENCY = 4

interface HackerNewsItem {
  readonly id?: unknown
  readonly title?: unknown
  readonly url?: unknown
  readonly score?: unknown
  readonly descendants?: unknown
  readonly time?: unknown
}

function numberConfig(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function parseHackerNewsItems(sourceId: string, items: readonly unknown[]): RawItem[] {
  const raws: RawItem[] = []

  for (const entry of items) {
    if (typeof entry !== 'object' || entry === null) continue
    const item = entry as HackerNewsItem
    if (typeof item.id !== 'number' || typeof item.title !== 'string' || item.title === '') continue

    const url =
      typeof item.url === 'string' && item.url !== ''
        ? item.url
        : `https://news.ycombinator.com/item?id=${item.id}`

    raws.push({
      sourceId,
      externalId: String(item.id),
      title: item.title,
      url,
      publishedAt: typeof item.time === 'number' ? item.time : undefined,
      metrics: {
        heat: typeof item.score === 'number' ? item.score : undefined,
        comments: typeof item.descendants === 'number' ? item.descendants : undefined,
        rank: raws.length + 1,
      },
    })
  }

  return raws
}

export const hackernewsTopAdapter: SourceAdapter = {
  id: 'hackernews-top',
  kind: 'api',

  async fetch(ctx: FetchContext) {
    const limit = Math.floor(numberConfig(ctx.config, 'item_limit', DEFAULT_ITEM_LIMIT))
    const options = { userAgent: ctx.userAgent, timeoutMs: ctx.timeoutMs }

    const ids = await fetchJson<unknown[]>(`${ctx.url}/topstories.json`, options)
    if (!ids.ok) {
      return err(ids.code, ids.message)
    }
    if (!Array.isArray(ids.data)) {
      return err('parse_error', 'topstories 响应不是数组')
    }

    const wanted = ids.data.filter((id): id is number => typeof id === 'number').slice(0, limit)
    const details = await mapLimited(wanted, SOURCE_CONCURRENCY, async (id) => {
      const item = await fetchJson<unknown>(`${ctx.url}/item/${id}.json`, options)
      return item.ok ? item.data : undefined
    })

    const raws = parseHackerNewsItems(ctx.sourceId, details)
    if (raws.length === 0) {
      return err('empty', 'topstories 有 id 但详情全部解析失败')
    }
    return ok(raws)
  },

  normalize(raw: RawItem, ctx: NormalizeContext) {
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
    }
  },
}
