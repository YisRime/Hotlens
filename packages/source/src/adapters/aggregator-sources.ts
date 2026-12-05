import { err, ok, JsonListSpecSchema, type JsonListSpec, type RawItem } from '@hotlens/util'

import { fetchJson } from '../fetcher'
import type { FetchContext, NormalizeContext, SourceAdapter, SourceErrorCode } from '../types'
import { parseJsonListItems } from './json-list'
import { toItem } from './shared'

export const SIXTY_SECONDS_BASE_URLS: readonly string[] = [
  'https://60s.viki.moe',
  'https://60s.crystelf.top',
  'https://api.elysiayanyu.top',
]

export const WEIBO_HOT_60S_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'weibo-hot',
  kind: 'api',
  items_path: 'data',
  title_path: 'title',
  url_path: 'link',
  external_id_path: 'link',
  heat_path: 'hot_value',
  max_items: 50,
  tags: ['热搜'],
})

export const ZHIHU_HOT_60S_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'zhihu-hot',
  kind: 'api',
  items_path: 'data',
  title_path: 'title',
  url_path: 'link',
  external_id_path: 'link',
  summary_path: 'detail',
  published_at_path: 'created_at',
  published_at_unit: 'ms',
  heat_path: 'hot_value_desc',
  max_items: 30,
  tags: ['热榜'],
})

function resolveBases(config: Record<string, unknown>): readonly string[] {
  const configured = config.base_urls
  if (Array.isArray(configured)) {
    const bases = configured.filter(
      (item): item is string => typeof item === 'string' && /^https?:\/\//.test(item),
    )
    if (bases.length > 0) return bases
  }
  return SIXTY_SECONDS_BASE_URLS
}

function createSixtySecondsAdapter(spec: JsonListSpec, path: string): SourceAdapter {
  return {
    id: spec.id,
    kind: 'api',

    async fetch(ctx: FetchContext) {
      let last: { code: SourceErrorCode; message: string } | undefined

      for (const base of resolveBases(ctx.config)) {
        const url = base.replace(/\/+$/, '') + path
        const response = await fetchJson<unknown>(url, {
          userAgent: ctx.userAgent,
          timeoutMs: ctx.timeoutMs,
        })

        if (!response.ok) {
          last = response
          continue
        }

        const raws = parseJsonListItems(spec.id, response.data, spec)
        if (raws.length === 0) {
          last = { code: 'parse_error', message: spec.id + ': 60s 返回空列表' }
          continue
        }
        return ok(raws)
      }

      return err(last?.code ?? 'network', last?.message ?? spec.id + ': 60s 所有实例不可用')
    },

    normalize(raw: RawItem, ctx: NormalizeContext) {
      return toItem(raw, ctx)
    },
  }
}

export const weiboHotAdapter: SourceAdapter = createSixtySecondsAdapter(WEIBO_HOT_60S_SPEC, '/v2/weibo')

export const zhihuHotAdapter: SourceAdapter = createSixtySecondsAdapter(ZHIHU_HOT_60S_SPEC, '/v2/zhihu')
