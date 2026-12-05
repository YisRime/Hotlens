import { err, ok, type Result } from '@hotlens/util'

import type { SourceErrorCode } from './types'
import { defaultHostLimiter } from './host-limiter'
import { resolveRedirect, resolveSafeUrl } from './url-safety'

export const DEFAULT_USER_AGENT = 'HotLens/0.1.0 (+https://github.com/hotlens/hotlens)'
export const DEFAULT_TIMEOUT_MS = 10_000
export const DEFAULT_CONCURRENCY = 4
export const DEFAULT_RETRY_COUNT = 1
export const DEFAULT_RETRY_BACKOFF_MS = 5_000

export interface FetchOptions {
  readonly userAgent?: string
  readonly timeoutMs?: number
  readonly accept?: string

  readonly allowPrivate?: boolean
}

function classifyHttpFailure(status: number): SourceErrorCode {

  if (status === 429) return 'rate_limit'

  if (status === 401 || status === 403 || status === 404 || status === 410) return 'blocked'
  return 'http_error'
}

const CONNECT_TIMEOUT_CODES: readonly string[] = [
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'ETIMEDOUT',
]

export function classifyNetworkFailure(error: unknown): SourceErrorCode {
  if (error instanceof DOMException && error.name === 'AbortError') return 'timeout'
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'timeout'
  if (error instanceof Error && error.name === 'AbortError') return 'timeout'
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout'

  const cause = error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined
  if (cause !== undefined && typeof cause.code === 'string' && CONNECT_TIMEOUT_CODES.includes(cause.code)) {
    return 'timeout'
  }

  return 'network'
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor
      cursor += 1
      const item = items[index]
      if (item === undefined) return
      results[index] = await task(item, index)
    }
  }

  const workerCount = Math.min(Math.max(limit, 1), Math.max(items.length, 1))
  await Promise.all(Array.from({ length: workerCount }, worker))
  return results
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function fetchText(
  url: string,
  options: FetchOptions = {},
): Promise<Result<string, SourceErrorCode>> {
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  const allowPrivate = options.allowPrivate ?? process.env.VITEST === 'true'

  try {
    let current = url
    for (let hop = 0; hop <= 5; hop += 1) {
      if (!allowPrivate) {
        const safe = await resolveSafeUrl(current)
        if (!safe.ok) return err('blocked', `URL 安全检查失败（${safe.reason}）：${safe.detail}`)
        current = safe.url.toString()
      }

      const response = await defaultHostLimiter.run(current, () =>
        fetch(current, {
          headers: {
            'user-agent': userAgent,
            accept: options.accept ?? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
          },
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'manual',
        }),
      )

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        if (location === null) return err('http_error', `HTTP ${response.status} 缺少 Location: ${current}`)
        if (hop === 5) return err('http_error', `重定向超过 5 次: ${url}`)
        if (allowPrivate) {
          try {
            current = new URL(location, current).toString()
          } catch {
            return err('bad_url' as SourceErrorCode, `重定向地址不合法: ${location}`)
          }
        } else {
          const next = resolveRedirect(current, location)
          if (!next.ok) return err('blocked', `重定向被拒绝（${next.reason}）：${next.detail}`)
          current = next.url.toString()
        }
        continue
      }

      if (!response.ok) {

        const retryAfter = response.headers.get('retry-after')
        const suffix = response.status === 429 && retryAfter !== null ? ` (retry-after: ${retryAfter})` : ''
        return err(
          classifyHttpFailure(response.status),
          `HTTP ${response.status} ${response.statusText}: ${current}${suffix}`,
        )
      }

      return ok(await response.text())
    }
    return err('http_error', `重定向超过 5 次: ${url}`)
  } catch (error) {
    return err(classifyNetworkFailure(error), `请求失败: ${messageOf(error)}`)
  }
}

export async function fetchJson<T>(
  url: string,
  options: FetchOptions = {},
): Promise<Result<T, SourceErrorCode>> {
  const text = await fetchText(url, { ...options, accept: 'application/json' })
  if (!text.ok) {
    return err(text.code, text.message)
  }

  try {
    return ok(JSON.parse(text.data) as T)
  } catch (error) {
    return err('parse_error', `JSON 解析失败: ${messageOf(error)}`)
  }
}
