import { err, ok, JsonListSpecSchema, type JsonListSpec, type RawItem } from '@hotlens/util'

import { fetchJson } from '../fetcher'
import { parseCount, parseDateToUnixSeconds, truncateSummary } from '../text'
import type { FetchContext, NormalizeContext, SourceAdapter } from '../types'
import { toItem } from './shared'

function formatIssues(error: {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[]
}): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ')
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

function toJsonValue(value: unknown): JsonValue | undefined {
  if (value === null) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  if (Array.isArray(value)) return value as JsonValue[]
  if (typeof value === 'object') return value as { [key: string]: JsonValue }
  return undefined
}

export function getJsonPath(input: unknown, path: string): JsonValue | undefined {
  if (path === '$' || path === '') return toJsonValue(input)

  return path.split('.').reduce<JsonValue | undefined>((current, segment) => {
    if (current === null || current === undefined) return undefined
    if (Array.isArray(current)) {
      const index = Number(segment)
      return Number.isInteger(index) ? current[index] : undefined
    }
    if (typeof current === 'object') {
      return current[segment]
    }
    return undefined
  }, toJsonValue(input))
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? undefined : trimmed
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function normalizeHttpUrl(value: string): string | undefined {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

function fillUrlTemplate(entry: unknown, template: string): string | undefined {
  let missing = false

  const filled = template.replace(/\{([^{}]+)\}/g, (_match, path: string) => {
    const value = stringValue(getJsonPath(entry, path))
    if (value === undefined) {
      missing = true
      return ''
    }
    return encodeURIComponent(value)
  })

  return missing ? undefined : filled
}

function itemsPaths(spec: JsonListSpec): string[] {
  return [spec.items_path, ...spec.items_path_fallbacks]
}

function findItemsArray(
  payload: unknown,
  paths: readonly string[],
): { readonly items: unknown[]; readonly path: string } | undefined {
  for (const path of paths) {
    const value = getJsonPath(payload, path)
    if (Array.isArray(value)) return { items: value, path }
  }
  return undefined
}

function titlePaths(spec: JsonListSpec): string[] {
  return [
    spec.title_path,
    ...(spec.title_fallback_path === undefined ? [] : [spec.title_fallback_path]),
    ...spec.title_path_fallbacks,
  ]
}

function urlPaths(spec: JsonListSpec): string[] {
  return [...(spec.url_path === undefined ? [] : [spec.url_path]), ...spec.url_path_fallbacks]
}

function readHeat(entry: unknown, heatPath: JsonListSpec['heat_path']): number | undefined {
  if (heatPath === undefined) return undefined

  const paths = Array.isArray(heatPath) ? heatPath : [heatPath]
  let total = 0
  let found = false

  for (const path of paths) {
    const value = getJsonPath(entry, path)
    const parsed =
      typeof value === 'number'
        ? Number.isFinite(value) && value >= 0
          ? value
          : undefined
        : typeof value === 'string'
          ? parseCount(value)
          : undefined

    if (parsed !== undefined) {
      total += parsed
      found = true
    }
  }

  return found ? total : undefined
}

function parseEpoch(value: number, unit: JsonListSpec['published_at_unit']): number | undefined {
  if (!Number.isFinite(value) || value <= 0) return undefined
  if (unit === 'ms') return Math.floor(value / 1000)
  if (unit === 's') return Math.floor(value)
  return Math.floor(value > 1_000_000_000_000 ? value / 1000 : value)
}

function parsePublishedAt(
  value: unknown,
  unit: JsonListSpec['published_at_unit'],
): number | undefined {
  if (typeof value === 'number') return parseEpoch(value, unit)
  if (typeof value === 'string') {
    const numeric = parseCount(value)
    if (numeric !== undefined) return parseEpoch(numeric, unit)
    return parseDateToUnixSeconds(value)
  }
  return undefined
}

function resolveItemUrl(entry: unknown, spec: JsonListSpec): string | undefined {
  for (const path of urlPaths(spec)) {
    const direct = stringValue(getJsonPath(entry, path))
    if (direct === undefined) continue
    const normalized = normalizeHttpUrl(direct)
    if (normalized !== undefined) return normalized
  }

  if (spec.url_template !== undefined) {
    const filled = fillUrlTemplate(entry, spec.url_template)
    if (filled !== undefined) {
      const normalized = normalizeHttpUrl(filled)
      if (normalized !== undefined) return normalized
    }
  }

  return undefined
}

export function parseJsonListItems(
  sourceId: string,
  payload: unknown,
  spec: JsonListSpec,
  maxItems: number = spec.max_items,
): RawItem[] {
  const found = findItemsArray(payload, itemsPaths(spec))
  if (found === undefined) return []
  const items = found.items

  const limit = Math.max(1, Math.min(spec.max_items, Math.floor(maxItems)))
  const raws: RawItem[] = []

  for (const [index, entry] of items.entries()) {
    if (raws.length >= limit) break

    let title: string | undefined
    for (const path of titlePaths(spec)) {
      const value = stringValue(getJsonPath(entry, path))
      if (value !== undefined) {
        title = value
        break
      }
    }
    if (title === undefined) continue
    if (spec.title_max_length !== undefined) {
      title = truncateSummary(title, spec.title_max_length)
    }

    const url = resolveItemUrl(entry, spec)
    if (url === undefined) continue

    const externalId =
      spec.external_id_path === undefined
        ? url
        : (stringValue(getJsonPath(entry, spec.external_id_path)) ?? url)
    const summaryValue =
      spec.summary_path === undefined ? undefined : stringValue(getJsonPath(entry, spec.summary_path))
    const publishedAt =
      spec.published_at_path === undefined
        ? undefined
        : parsePublishedAt(getJsonPath(entry, spec.published_at_path), spec.published_at_unit)

    const heat = readHeat(entry, spec.heat_path)
    const metrics: { heat?: number; rank: number } = { rank: index + 1 }
    if (heat !== undefined) metrics.heat = heat

    const tags = spec.tags !== undefined && spec.tags.length > 0 ? [...spec.tags] : undefined
    const raw: RawItem = { sourceId, externalId, title, url, metrics }
    if (summaryValue !== undefined) raw.summary = truncateSummary(summaryValue)
    if (publishedAt !== undefined) raw.publishedAt = publishedAt
    if (tags !== undefined) raw.tags = tags

    raws.push(raw)
  }

  return raws
}

function positiveNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : fallback
}

export function createJsonListAdapter(input: unknown): SourceAdapter {
  const parsed = JsonListSpecSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error('JSON 列表源配置无效: ' + formatIssues(parsed.error))
  }
  const spec = parsed.data

  return {
    id: spec.id,
    kind: spec.kind,

    async fetch(ctx: FetchContext) {
      const response = await fetchJson<unknown>(ctx.url, {
        userAgent: ctx.userAgent,
        timeoutMs: ctx.timeoutMs,
      })
      if (!response.ok) {
        return err(response.code, response.message)
      }

      const paths = itemsPaths(spec)
      const found = findItemsArray(response.data, paths)
      if (found === undefined) {
        return err('parse_error', `响应里 ${paths.join(' / ')} 都不是数组`)
      }
      if (found.items.length === 0) {
        return err('empty', `响应里 ${found.path} 是空数组`)
      }

      const limit = Math.min(spec.max_items, positiveNumber(ctx.config.item_limit, spec.max_items))
      const raws = parseJsonListItems(ctx.sourceId, response.data, spec, limit)
      if (raws.length === 0) {
        return err(
          'parse_error',
          `响应里 ${found.path} 没有可用条目（缺 title/url；标题试过 ${titlePaths(spec).join(' / ')}，URL 试过 ${urlPaths(spec).join(' / ') || spec.url_template || '无'}）`,
        )
      }
      return ok(raws)
    },

    normalize(raw: RawItem, ctx: NormalizeContext) {
      return toItem(raw, ctx)
    },
  }
}

export const JUEJIN_HOT_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'juejin-hot',
  kind: 'api',
  items_path: 'data',
  title_path: 'content.title',
  url_template: 'https://juejin.cn/post/{content.content_id}',
  external_id_path: 'content.content_id',
  heat_path: 'content_counter.hot_rank',
  max_items: 50,
  tags: ['热榜'],
})

export const juejinHotAdapter: SourceAdapter = createJsonListAdapter(JUEJIN_HOT_SPEC)

export const TOUTIAO_HOT_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'toutiao-hot',
  kind: 'api',
  items_path: 'data',
  title_path: 'Title',
  url_path: 'Url',
  external_id_path: 'ClusterIdStr',
  heat_path: 'HotValue',
  max_items: 50,
  tags: ['热榜'],
})

export const toutiaoHotAdapter: SourceAdapter = createJsonListAdapter(TOUTIAO_HOT_SPEC)

export const THEPAPER_HOT_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'thepaper-hot',
  kind: 'api',
  items_path: 'data.hotNews',
  title_path: 'name',
  url_template: 'https://www.thepaper.cn/newsDetail_forward_{contId}',
  external_id_path: 'contId',
  published_at_path: 'pubTimeLong',
  published_at_unit: 'ms',
  heat_path: ['praiseTimes', 'interactionNum'],
  max_items: 20,
  tags: ['热榜'],
})

export const thepaperHotAdapter: SourceAdapter = createJsonListAdapter(THEPAPER_HOT_SPEC)

export const WALLSTREETCN_LIVE_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'wallstreetcn-live',
  kind: 'api',
  items_path: 'data.items',
  title_path: 'title',
  title_fallback_path: 'content_text',
  title_max_length: 80,
  url_path: 'uri',
  url_template: 'https://wallstreetcn.com/livenews/{id}',
  external_id_path: 'id',
  published_at_path: 'display_time',
  heat_path: 'comment_count',
  max_items: 20,
  tags: ['快讯'],
})

export const wallstreetcnLiveAdapter: SourceAdapter = createJsonListAdapter(WALLSTREETCN_LIVE_SPEC)

export const NETEASE_NEWS_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'netease-news',
  kind: 'api',
  items_path: 'data.list',
  title_path: 'title',
  url_path: 'url',
  external_id_path: 'docid',
  published_at_path: 'publishTime',
  max_items: 100,
  tags: ['新闻'],
})

export const neteaseNewsAdapter: SourceAdapter = createJsonListAdapter(NETEASE_NEWS_SPEC)

export const SINA_HOT_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'sina-hot',
  kind: 'api',
  items_path: 'data.hotList',
  title_path: 'info.title',
  url_path: 'base.base.url',
  external_id_path: 'base.base.uniqueId',
  heat_path: 'info.hotValue',
  max_items: 45,
  tags: ['热搜'],
})

export const sinaHotAdapter: SourceAdapter = createJsonListAdapter(SINA_HOT_SPEC)

export const IFANR_BUZZ_SPEC: JsonListSpec = JsonListSpecSchema.parse({
  id: 'ifanr-buzz',
  kind: 'api',
  items_path: 'objects',
  title_path: 'post_title',
  url_template: 'https://www.ifanr.com/{post_id}',
  external_id_path: 'post_id',
  published_at_path: 'created_at',
  heat_path: ['like_count', 'comment_count'],
  max_items: 20,
  tags: ['快讯'],
})

export const ifanrBuzzAdapter: SourceAdapter = createJsonListAdapter(IFANR_BUZZ_SPEC)
