import { err, ok, type RawItem } from '@hotlens/util'

import type { FetchContext, NormalizeContext, SourceAdapter } from '../types'
import { toItem } from './shared'

const DEFAULT_ENDPOINT = 'https://api.x.com/2/tweets/search/recent'
const DEFAULT_LIMIT = 20
const DEFAULT_PAGES = 2
const MIN_RESULTS = 10
const MAX_RESULTS = 100

interface XTweet {
  readonly id?: unknown
  readonly text?: unknown
  readonly created_at?: unknown
  readonly author_id?: unknown
  readonly public_metrics?: {
    readonly retweet_count?: unknown
    readonly reply_count?: unknown
    readonly like_count?: unknown
    readonly quote_count?: unknown
  }
}

interface XUser {
  readonly id?: unknown
  readonly username?: unknown
}

interface XSearchPayload {
  readonly data?: unknown
  readonly includes?: { readonly users?: unknown }
  readonly meta?: { readonly next_token?: unknown }
}

export function parseXSearchResponse(sourceId: string, payload: unknown): RawItem[] {
  if (typeof payload !== 'object' || payload === null) return []
  const body = payload as XSearchPayload
  if (!Array.isArray(body.data)) return []

  const users = new Map<string, string>()
  const included = body.includes?.users
  if (Array.isArray(included)) {
    for (const raw of included) {
      const user = raw as XUser
      if (typeof user.id === 'string' && typeof user.username === 'string') users.set(user.id, user.username)
    }
  }

  const raws: RawItem[] = []
  for (const raw of body.data) {
    const tweet = raw as XTweet
    if (typeof tweet.id !== 'string' || tweet.id === '') continue
    if (typeof tweet.text !== 'string' || tweet.text.trim() === '') continue
    const text = tweet.text.trim()
    const username = typeof tweet.author_id === 'string' ? users.get(tweet.author_id) : undefined
    const url = username === undefined ? `https://x.com/i/web/status/${tweet.id}` : `https://x.com/${username}/status/${tweet.id}`
    const metrics = tweet.public_metrics
    const heat =
      metrics === undefined
        ? undefined
        : (typeof metrics.like_count === 'number' ? metrics.like_count : 0) +
          (typeof metrics.retweet_count === 'number' ? metrics.retweet_count : 0) +
          (typeof metrics.quote_count === 'number' ? metrics.quote_count : 0)
    raws.push({
      sourceId,
      externalId: tweet.id,
      title: text.slice(0, 200),
      url,
      summary: text,
      publishedAt: typeof tweet.created_at === 'string' ? Math.floor(Date.parse(tweet.created_at) / 1000) : undefined,
      metrics: {
        ...(heat === undefined ? {} : { heat }),
        ...(typeof metrics?.reply_count === 'number' ? { comments: metrics.reply_count } : {}),
        rank: raws.length + 1,
      },
      tags: ['x'],
    })
  }
  return raws
}

function numberConfig(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export const xApiAdapter: SourceAdapter = {
  id: 'x-api',
  kind: 'api',

  async fetch(ctx: FetchContext) {
    const token = (process.env.X_BEARER_TOKEN ?? '').trim()
    if (token === '') {
      return err('blocked', '未配置 X_BEARER_TOKEN：X 连接器只读官方 API，不登录、不存 cookie')
    }
    const query = typeof ctx.config.query === 'string' ? ctx.config.query.trim() : ''
    if (query === '') return err('blocked', 'X 源缺少 config.query（例如 "from:OpenAI"）')

    const endpoint = typeof ctx.config.endpoint === 'string' && ctx.config.endpoint !== '' ? ctx.config.endpoint : DEFAULT_ENDPOINT
    const limit = Math.max(MIN_RESULTS, Math.min(MAX_RESULTS, Math.floor(numberConfig(ctx.config, 'item_limit', DEFAULT_LIMIT))))
    const pages = Math.max(1, Math.floor(numberConfig(ctx.config, 'pages', DEFAULT_PAGES)))
    const raws: RawItem[] = []
    const seen = new Set<string>()
    let nextToken: string | undefined

    for (let page = 0; page < pages; page += 1) {
      const url = new URL(endpoint)
      url.searchParams.set('query', query)
      url.searchParams.set('max_results', String(limit))
      url.searchParams.set('tweet.fields', 'created_at,public_metrics,author_id')
      url.searchParams.set('expansions', 'author_id')
      url.searchParams.set('user.fields', 'username')
      if (nextToken !== undefined) url.searchParams.set('next_token', nextToken)

      let response: Response
      try {
        response = await fetch(url, {
          headers: { authorization: 'Bearer ' + token, 'user-agent': ctx.userAgent },
          signal: AbortSignal.timeout(ctx.timeoutMs),
        })
      } catch (error) {
        return err('network', error instanceof Error ? error.message : String(error))
      }
      if (response.status === 429) {
        const reset = response.headers.get('x-rate-limit-reset')
        return err('rate_limit', 'HTTP 429' + (reset === null ? '' : '（重置 ' + reset + '）'))
      }
      if (response.status === 401 || response.status === 403) return err('blocked', 'HTTP ' + String(response.status))
      if (!response.ok) return err('http_error', 'HTTP ' + String(response.status))

      const payload: unknown = await response.json().catch(() => null)
      const pageItems = parseXSearchResponse(ctx.sourceId, payload)
      for (const item of pageItems) {
        const key = item.externalId ?? item.url
        if (seen.has(key)) continue
        seen.add(key)
        raws.push(item)
      }
      const next = (payload as XSearchPayload | null)?.meta?.next_token
      if (typeof next !== 'string' || next === '' || raws.length >= limit) break
      nextToken = next
    }
    if (raws.length === 0) return err('empty', 'X API 没有返回条目')
    return ok(raws.slice(0, limit))
  },

  normalize(raw: RawItem, ctx: NormalizeContext) {
    return toItem(raw, ctx)
  },
}
