import { lookup } from 'node:dns/promises'

export type UrlSafetyReason =
  | 'bad_url'
  | 'bad_scheme'
  | 'credentials'
  | 'private_host'
  | 'metadata_host'
  | 'too_long'
  | 'dns_failed'

export interface UrlSafetyOk { readonly ok: true; readonly url: URL }
export interface UrlSafetyErr { readonly ok: false; readonly reason: UrlSafetyReason; readonly detail: string }
export type UrlSafetyResult = UrlSafetyOk | UrlSafetyErr

const MAX_URL_LENGTH = 2048

function ipv4Parts(host: string): number[] | null {
  const parts = host.split('.')
  if (parts.length !== 4) return null
  const nums = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN))
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null
  return nums
}

function isPrivateIpv4(host: string): boolean {
  const parts = ipv4Parts(host)
  if (parts === null) return false
  const a = parts[0] ?? 0
  const b = parts[1] ?? 0
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

function isPrivateIpv6(host: string): boolean {
  const value = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (value === '::1' || value === '::') return true
  if (value.startsWith('fc') || value.startsWith('fd')) return true
  if (value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb')) return true
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped !== null) return isPrivateIpv4(mapped[1] ?? '')
  return false
}

export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true
  if (host === 'metadata.google.internal' || host === 'metadata' || host.endsWith('.internal')) return true
  if (host.includes(':')) return isPrivateIpv6(host)
  return isPrivateIpv4(host)
}

export function validatePublicUrl(raw: string): UrlSafetyResult {
  if (raw.length > MAX_URL_LENGTH) return { ok: false, reason: 'too_long', detail: 'URL 超过 2048 字符' }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, reason: 'bad_url', detail: '不是合法 URL' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: 'bad_scheme', detail: '只允许 http(s)' }
  }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, reason: 'credentials', detail: 'URL 不能带用户名/密码' }
  }
  if (isPrivateHostname(url.hostname)) {
    return { ok: false, reason: 'private_host', detail: '拒绝私网/环回/元数据地址: ' + url.hostname }
  }
  return { ok: true, url }
}

export async function resolveSafeUrl(
  raw: string,
  resolver: (host: string) => Promise<readonly { address: string }[]> = (host) => lookup(host, { all: true }),
): Promise<UrlSafetyResult> {
  const checked = validatePublicUrl(raw)
  if (!checked.ok) return checked
  const host = checked.url.hostname
  if (host.includes(':') || ipv4Parts(host) !== null) return checked
  let addresses: readonly { address: string }[]
  try {
    addresses = await resolver(host)
  } catch {
    return { ok: false, reason: 'dns_failed', detail: 'DNS 解析失败: ' + host }
  }
  for (const entry of addresses) {
    if (isPrivateHostname(entry.address)) {
      return { ok: false, reason: 'private_host', detail: '域名解析到私网地址: ' + host + ' -> ' + entry.address }
    }
  }
  return checked
}

export function resolveRedirect(current: string, location: string): UrlSafetyResult {
  let next: URL
  try {
    next = new URL(location, current)
  } catch {
    return { ok: false, reason: 'bad_url', detail: '重定向地址不合法' }
  }
  return validatePublicUrl(next.toString())
}
