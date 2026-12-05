import { err, ok, JsonListSpecSchema, type RawItem } from '@hotlens/util'

import { fetchJson } from '../fetcher'
import type { FetchContext, NormalizeContext, SourceAdapter, SourceErrorCode } from '../types'
import { parseJsonListItems } from './json-list'
import { toItem } from './shared'

export const CANKAOXIAOXI_URLS: readonly string[] = [
  'https://china.cankaoxiaoxi.com/json/channel/zhongguo/list.json',
  'https://china.cankaoxiaoxi.com/json/channel/guandian/list.json',
  'https://china.cankaoxiaoxi.com/json/channel/gj/list.json',
]

const CANKAOXIAOXI_SPEC = JsonListSpecSchema.parse({
  id: 'cankaoxiaoxi',
  kind: 'api',
  items_path: 'list',
  title_path: 'data.title',
  url_path: 'data.url',
  external_id_path: 'data.id',
  published_at_path: 'data.publishTime',
  max_items: 50,
  tags: ['新闻'],
})

export function parseCankaoxiaoxiPages(pages: readonly unknown[]): RawItem[] {
  const byId = new Map<string, RawItem>()

  for (const page of pages) {
    for (const raw of parseJsonListItems('cankaoxiaoxi', page, CANKAOXIAOXI_SPEC)) {
      const key = raw.externalId ?? raw.url
      if (!byId.has(key)) byId.set(key, raw)
    }
  }

  return [...byId.values()]
    .sort((left, right) => (right.publishedAt ?? 0) - (left.publishedAt ?? 0))
    .map((raw, index) => ({ ...raw, metrics: { ...raw.metrics, rank: index + 1 } }))
}

export const cankaoxiaoxiAdapter: SourceAdapter = {
  id: 'cankaoxiaoxi',
  kind: 'api',

  async fetch(ctx: FetchContext) {
    const pages: unknown[] = []
    let lastCode: SourceErrorCode | undefined
    let lastMessage = ''

    for (const url of CANKAOXIAOXI_URLS) {
      const response = await fetchJson<unknown>(url, {
        userAgent: ctx.userAgent,
        timeoutMs: ctx.timeoutMs,
      })
      if (!response.ok) {
        lastCode = response.code
        lastMessage = response.message
        continue
      }
      pages.push(response.data)
    }

    if (pages.length === 0) {
      return err(lastCode ?? 'network', lastMessage || '参考消息三路都没有返回可用响应')
    }

    const raws = parseCankaoxiaoxiPages(pages)
    if (raws.length === 0) {
      return err('parse_error', '参考消息三路都没有可用条目（缺 title/url）')
    }
    return ok(raws)
  },

  normalize(raw: RawItem, ctx: NormalizeContext) {
    return toItem(raw, ctx)
  },
}
