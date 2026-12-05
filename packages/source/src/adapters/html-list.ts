import { load } from 'cheerio'

import { err, ok, type RawItem } from '@hotlens/util'

import { fetchText } from '../fetcher'
import { truncateSummary } from '../text'
import type { SourceAdapter } from '../types'
import { toItem } from './shared'

export interface HtmlListSpec {
  readonly id: string
  readonly baseUrl: string
  readonly selector: string

  readonly selectorFallbacks?: readonly string[]
  readonly minTitleLength: number
  readonly maxItems: number
  readonly tags: readonly string[]
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function toAbsoluteUrl(href: string, baseUrl: string): string | undefined {
  try {
    const url = new URL(href, baseUrl)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

function selectors(spec: HtmlListSpec): string[] {
  return [spec.selector, ...(spec.selectorFallbacks ?? [])]
}

function parseWithSelector(
  sourceId: string,
  html: string,
  spec: HtmlListSpec,
  selector: string,
): RawItem[] {
  const $ = load(html)
  const raws: RawItem[] = []
  const seen = new Set<string>()

  $(selector).each((_, element) => {
    const title = truncateSummary(cleanText($(element).text()), 160)
    if (title.length < spec.minTitleLength) return

    const href = $(element).attr('href')
    if (href === undefined) return

    const url = toAbsoluteUrl(href, spec.baseUrl)
    if (url === undefined || seen.has(url)) return
    seen.add(url)

    raws.push({
      sourceId,
      externalId: url,
      title,
      url,
      metrics: { rank: raws.length + 1 },
      tags: [...spec.tags],
    })
  })

  return raws.slice(0, spec.maxItems)
}

export function parseHtmlLinks(sourceId: string, html: string, spec: HtmlListSpec): RawItem[] {
  for (const selector of selectors(spec)) {
    const raws = parseWithSelector(sourceId, html, spec, selector)
    if (raws.length > 0) return raws
  }
  return []
}

export function createHtmlListAdapter(spec: HtmlListSpec): SourceAdapter {
  if (spec.id.trim() === '' || spec.selector.trim() === '') {
    throw new Error('HTML 列表源配置无效: id/selector 不能为空')
  }
  if (spec.selectorFallbacks?.some((selector) => selector.trim() === '')) {
    throw new Error('HTML 列表源配置无效: selectorFallbacks 不能含空选择器')
  }

  return {
    id: spec.id,
    kind: 'hotlist',
    async fetch(ctx) {
      const response = await fetchText(ctx.url, {
        userAgent: ctx.userAgent,
        timeoutMs: ctx.timeoutMs,
      })
      if (!response.ok) return response

      const raws = parseHtmlLinks(ctx.sourceId, response.data, spec)
      if (raws.length === 0) {
        return err(
          'parse_error',
          `${spec.id}: 页面上找不到可用的链接（选择器试过 ${selectors(spec).join(' / ')}）`,
        )
      }
      return ok(raws)
    },
    normalize(raw, ctx) {
      return toItem(raw, ctx)
    },
  }
}

export const DOUBAN_GROUP_SPEC: HtmlListSpec = {
  id: 'douban-group',
  baseUrl: 'https://www.douban.com',
  selector: 'a[href*="/group/topic/"]',
  minTitleLength: 4,
  maxItems: 30,
  tags: ['小组'],
}
export const doubanGroupAdapter: SourceAdapter = createHtmlListAdapter(DOUBAN_GROUP_SPEC)

export const DOUBAN_MOVIE_SPEC: HtmlListSpec = {
  id: 'douban-movie',
  baseUrl: 'https://movie.douban.com',
  selector: 'a[href*="movie.douban.com/subject/"]',
  minTitleLength: 4,
  maxItems: 40,
  tags: ['电影'],
}
export const doubanMovieAdapter: SourceAdapter = createHtmlListAdapter(DOUBAN_MOVIE_SPEC)

export const JIANSHU_SPEC: HtmlListSpec = {
  id: 'jianshu',
  baseUrl: 'https://www.jianshu.com',
  selector: 'a[href^="/p/"]',
  minTitleLength: 4,
  maxItems: 30,
  tags: ['文章'],
}
export const jianshuAdapter: SourceAdapter = createHtmlListAdapter(JIANSHU_SPEC)

export const GELONGHUI_SPEC: HtmlListSpec = {
  id: 'gelonghui',
  baseUrl: 'https://www.gelonghui.com',
  selector: 'a[href^="/p/"]',
  minTitleLength: 4,
  maxItems: 30,
  tags: ['资讯'],
}
export const gelonghuiAdapter: SourceAdapter = createHtmlListAdapter(GELONGHUI_SPEC)
