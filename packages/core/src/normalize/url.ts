import { err, ok, type Result } from '@hotlens/util'

export type NormalizeUrlErrorCode = 'invalid_url'

const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:']

const CANONICAL_PROTOCOL = 'https:'

const TRACKING_PARAM_PATTERNS: readonly RegExp[] = [

  /^utm_/i,

  /^(gclid|fbclid|msclkid|dclid|yclid|twclid|ttclid|igshid|gbraid|wbraid|ef_id|s_kwcid)$/i,

  /^(mc_cid|mc_eid|_hsenc|_hsmi|vero_id|vero_conv|oly_anon_id|oly_enc_id)$/i,

  /^(spm|scm|vd_source|si)$/i,
  /^share_/i,
]

function isTrackingParam(key: string): boolean {
  return TRACKING_PARAM_PATTERNS.some((pattern) => pattern.test(key))
}

function compareParams(a: readonly [string, string], b: readonly [string, string]): number {
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1
  return 0
}

function stripTrailingSlash(pathname: string): string {
  if (pathname.length <= 1) return pathname
  return pathname.replace(/\/+$/, '')
}

export function resolveUrl(base: string, raw: string): Result<string, NormalizeUrlErrorCode> {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return err('invalid_url', 'URL 为空')
  }

  let absolute: string
  try {
    absolute = new URL(trimmed, base).toString()
  } catch {
    return err('invalid_url', `无法基于 ${base} 解析: ${trimmed}`)
  }

  return normalizeUrl(absolute)
}

export function normalizeUrl(raw: string): Result<string, NormalizeUrlErrorCode> {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return err('invalid_url', 'URL 为空')
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return err('invalid_url', `无法解析 URL: ${trimmed}`)
  }

  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
    return err('invalid_url', `不支持的协议: ${parsed.protocol}`)
  }

  parsed.protocol = CANONICAL_PROTOCOL
  if (parsed.port === '443' || parsed.port === '80') {
    parsed.port = ''
  }
  parsed.hash = ''
  parsed.pathname = stripTrailingSlash(parsed.pathname)

  const kept: [string, string][] = []
  for (const [key, value] of parsed.searchParams) {
    if (!isTrackingParam(key)) {
      kept.push([key, value])
    }
  }
  kept.sort(compareParams)

  parsed.search = ''
  for (const [key, value] of kept) {
    parsed.searchParams.append(key, value)
  }

  return ok(parsed.toString())
}
