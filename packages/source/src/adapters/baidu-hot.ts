import { load } from 'cheerio'

import { err, ok, type RawItem } from '@hotlens/util'

import { fetchText } from '../fetcher'
import { parseCount } from '../text'
import type { SourceAdapter } from '../types'
import { toItem } from './shared'

const TITLE_SELECTOR = '.c-single-text-ellipsis'

const HOT_SELECTOR = '.hot-index_1Bl1a'

const SEARCH_BASE = 'https://www.baidu.com/s?wd='

export function parseBaiduHot(sourceId: string, html: string): RawItem[] {
  const $ = load(html)
  const raws: RawItem[] = []
  const seen = new Set<string>()

  $(TITLE_SELECTOR).each((index, element) => {
    const title = $(element).text().replace(/\s+/g, ' ').trim()
    if (title === '' || seen.has(title)) return
    seen.add(title)

    const card = $(element).closest('[class*="category-wrap"], [class*="line_"]')
    const hot = card.find(HOT_SELECTOR).first().text().trim()

    raws.push({
      sourceId,
      externalId: title,
      title,
      url: SEARCH_BASE + encodeURIComponent(title),
      metrics: { heat: parseCount(hot), rank: index + 1 },
      tags: ['热搜'],
    })
  })

  return raws
}

export const baiduHotAdapter: SourceAdapter = {
  id: 'baidu-hot',
  kind: 'hotlist',

  async fetch(ctx) {
    const html = await fetchText(ctx.url, { userAgent: ctx.userAgent, timeoutMs: ctx.timeoutMs })
    if (!html.ok) {
      return err(html.code, html.message)
    }

    const raws = parseBaiduHot(ctx.sourceId, html.data)
    if (raws.length === 0) {
      return err('parse_error', '页面上找不到 ' + TITLE_SELECTOR + '，选择器可能已失效')
    }
    return ok(raws)
  },

  normalize(raw, ctx) {
    return toItem(raw, ctx)
  },
}
