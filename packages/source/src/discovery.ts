import { load } from 'cheerio'

import type { Result } from '@hotlens/util'

import { fetchText, type FetchOptions } from './fetcher'
import { parseFeedXml } from './adapters/sspai-feed'
import { validatePublicUrl } from './url-safety'
import type { SourceErrorCode } from './types'

export type FetchText = (url: string, options?: FetchOptions) => Promise<Result<string, SourceErrorCode>>

export interface DiscoveredFeed {
  readonly siteUrl: string
  readonly feedUrl: string
  readonly title: string
  readonly kind: 'rss' | 'atom' | 'json'
  readonly score: number
  readonly itemCount: number
  readonly reasons: readonly string[]
}

export interface DiscoveryDeps {
  readonly fetchText?: FetchText
}

const FEED_TYPES: readonly { type: string; kind: 'rss' | 'atom' | 'json' }[] = [
  { type: 'application/rss+xml', kind: 'rss' },
  { type: 'application/atom+xml', kind: 'atom' },
  { type: 'application/feed+json', kind: 'json' },
  { type: 'application/json', kind: 'json' },
]

export const COMMON_FEED_PATHS: readonly string[] = [
  '/feed',
  '/feed.xml',
  '/rss',
  '/rss.xml',
  '/atom.xml',
  '/index.xml',
  '/feeds/posts/default',
  '/blog/feed',
]

export function robotsAllows(robotsText: string, path: string): boolean {
  const lines = robotsText.split(/\r?\n/)
  let applies = false
  let sawRule = false
  let best = -1
  let allowed = true

  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()

    if (key === 'user-agent') {
      applies = value === '*'
      continue
    }
    if (!applies) continue
    if (key !== 'allow' && key !== 'disallow') continue
    if (value === '') continue

    sawRule = true
    const prefix = value.endsWith('$') ? value.slice(0, -1) : value
    if (path.startsWith(prefix) && prefix.length >= best) {

      if (prefix.length > best || key === 'allow') {
        best = prefix.length
        allowed = key === 'allow'
      }
    }
  }
  return sawRule ? allowed : true
}

export function extractFeedLinks(
  html: string,
  siteUrl: string,
): { url: string; title: string; kind: 'rss' | 'atom' | 'json' }[] {
  const $ = load(html)
  const found = new Map<string, { url: string; title: string; kind: 'rss' | 'atom' | 'json' }>()
  $('link[rel~="alternate"]').each((_, element) => {
    const node = $(element)
    const type = (node.attr('type') ?? '').toLowerCase()
    const href = node.attr('href')
    if (href === undefined || href.trim() === '') return
    const match = FEED_TYPES.find((entry) => type.includes(entry.type))
    if (match === undefined) return
    let url: string
    try {
      url = new URL(href, siteUrl).toString()
    } catch {
      return
    }
    if (!url.startsWith('http://') && !url.startsWith('https://')) return
    if (found.has(url)) return
    found.set(url, { url, title: node.attr('title')?.trim() ?? '', kind: match.kind })
  })
  return [...found.values()]
}

export function extractSitemapPages(xml: string, limit = 5): string[] {
  const pages: string[] = []
  const pattern = /<loc>\s*([^<\s]+)\s*<\/loc>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(xml)) !== null) {
    const url = match[1]
    if (url === undefined) continue
    if (!url.startsWith('http://') && !url.startsWith('https://')) continue
    if (/\.(?:xml|jpg|jpeg|png|gif|webp|pdf|zip)$/i.test(url)) continue
    pages.push(url)
    if (pages.length >= limit) break
  }
  return pages
}

function originOf(siteUrl: string): string {
  try {
    return new URL(siteUrl).origin
  } catch {
    return siteUrl
  }
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname
  } catch {
    return url
  }
}

function ratio(values: readonly boolean[]): number {
  return values.length === 0 ? 0 : values.filter(Boolean).length / values.length
}

export async function evaluateFeed(
  siteUrl: string,
  feedUrl: string,
  kind: 'rss' | 'atom' | 'json',
  deps: DiscoveryDeps = {},
): Promise<{ ok: true; feed: DiscoveredFeed } | { ok: false; reason: string }> {
  const safe = validatePublicUrl(feedUrl)
  if (!safe.ok) return { ok: false, reason: 'unsafe_url:' + safe.reason }
  const get = deps.fetchText ?? fetchText
  const robots = await get(originOf(siteUrl) + '/robots.txt', { accept: 'text/plain' })
  const robotsText = robots.ok ? robots.data : ''
  const robotsAllowed = robotsAllows(robotsText, pathOf(feedUrl))
  if (!robotsAllowed) return { ok: false, reason: 'robots_disallow' }

  const response = await get(feedUrl, { accept: 'application/rss+xml,application/atom+xml,application/feed+json,application/xml' })
  if (!response.ok) return { ok: false, reason: 'fetch:' + response.code }

  let items: ReturnType<typeof parseFeedXml>
  try {
    items = parseFeedXml('discovery', response.data)
  } catch {
    return { ok: false, reason: 'parse_error' }
  }
  if (items.length < 5) return { ok: false, reason: 'too_few_items:' + String(items.length) }

  const titles = ratio(items.map((item) => item.title.trim().length > 0))
  const links = ratio(items.map((item) => item.url.trim().length > 0))
  if (titles < 0.9 || links < 0.9) return { ok: false, reason: 'missing_fields' }

  const dated = ratio(items.map((item) => item.publishedAt !== null && item.publishedAt !== undefined))
  const https = feedUrl.startsWith('https://')
  let score = 40
  score += items.length >= 10 ? 20 : 10
  score += dated >= 0.8 ? 15 : 0
  score += titles === 1 ? 10 : 5
  score += https ? 5 : 0
  score += 10
  score = Math.min(100, score)

  const reasons = [
    'items:' + String(items.length),
    'dated:' + String(Math.round(dated * 100)) + '%',
    'titles:' + String(Math.round(titles * 100)) + '%',
    https ? 'https' : 'http',
    'robots:allow',
  ]

  return {
    ok: true,
    feed: {
      siteUrl,
      feedUrl,
      title: new URL(siteUrl).hostname,
      kind,
      score,
      itemCount: items.length,
      reasons,
    },
  }
}

const NOISE_FEED_PATHS: readonly RegExp[] = [/\/comments\/feed\/?$/i, /\/web-stories\//i]

export function isNoiseFeed(feedUrl: string): boolean {
  return NOISE_FEED_PATHS.some((pattern) => pattern.test(feedUrl))
}

export async function discoverSite(siteUrl: string, deps: DiscoveryDeps = {}): Promise<DiscoveredFeed[]> {
  const safeSite = validatePublicUrl(siteUrl)
  if (!safeSite.ok) return []
  const get = deps.fetchText ?? fetchText
  let normalized: string
  try {
    const url = new URL(siteUrl)
    url.hash = ''
    normalized = url.toString()
  } catch {
    return []
  }

  const homepage = await get(normalized, { accept: 'text/html' })
  if (!homepage.ok) return []

  const links = extractFeedLinks(homepage.data, normalized)
  const candidates = new Map<string, { url: string; title: string; kind: 'rss' | 'atom' | 'json' }>()
  for (const link of links) candidates.set(link.url, link)

  if (candidates.size === 0) {
    const sitemap = await get(originOf(normalized) + '/sitemap.xml', { accept: 'application/xml' })
    if (sitemap.ok) {
      for (const page of extractSitemapPages(sitemap.data, 3)) {
        const response = await get(page, { accept: 'text/html' })
        if (!response.ok) continue
        for (const link of extractFeedLinks(response.data, page)) candidates.set(link.url, link)
      }
    }
  }

  if (candidates.size === 0) {
    for (const path of COMMON_FEED_PATHS) {
      const url = originOf(normalized) + path
      candidates.set(url, { url, title: '', kind: 'rss' })
    }
  }

  const results: DiscoveredFeed[] = []
  for (const candidate of candidates.values()) {
    if (isNoiseFeed(candidate.url)) continue
    const evaluated = await evaluateFeed(normalized, candidate.url, candidate.kind, deps)
    if (evaluated.ok) {
      results.push({
        ...evaluated.feed,
        title: candidate.title === '' ? evaluated.feed.title : candidate.title,
      })
    }
  }
  return results.sort((a, b) => b.score - a.score)
}
