import { load } from 'cheerio'

import { err, ok, type RawItem } from '@hotlens/util'

import { fetchText } from '../fetcher'
import { parseCount, truncateSummary } from '../text'
import type { FetchContext, NormalizeContext, SourceAdapter } from '../types'
import { toItem } from './shared'

const ARTICLE_SELECTOR = 'article.Box-row'

const GITHUB_ORIGIN = 'https://github.com'

export function parseTrendingHtml(sourceId: string, html: string): RawItem[] {
  const $ = load(html)
  const raws: RawItem[] = []

  $(ARTICLE_SELECTOR).each((_, element) => {
    const article = $(element)
    const anchor = article.find('h2 a').first()
    const href = anchor.attr('href')?.trim() ?? ''
    const fullName = anchor.text().replace(/\s+/g, ' ').trim().replace(/\s*\/\s*/, '/')
    if (href === '' || fullName === '') return

    const description = article.find('p').first().text().replace(/\s+/g, ' ').trim()
    const stars = parseCount(article.find('a[href*="/stargazers"]').first().text())
    const language = article.find('[itemprop="programmingLanguage"]').first().text().trim()

    raws.push({
      sourceId,
      externalId: href,
      title: fullName,
      url: GITHUB_ORIGIN + href,
      summary: description === '' ? undefined : truncateSummary(description),
      metrics: { heat: stars, rank: raws.length + 1 },
      tags: language === '' ? undefined : [language],
    })
  })

  return raws
}

export const githubTrendingAdapter: SourceAdapter = {
  id: 'github-trending',
  kind: 'hotlist',

  async fetch(ctx: FetchContext) {
    const html = await fetchText(ctx.url, { userAgent: ctx.userAgent, timeoutMs: ctx.timeoutMs })
    if (!html.ok) {
      return err(html.code, html.message)
    }

    const raws = parseTrendingHtml(ctx.sourceId, html.data)
    if (raws.length === 0) {
      return err('parse_error', '页面上找不到 ' + ARTICLE_SELECTOR + '，选择器可能已失效')
    }
    return ok(raws)
  },

  normalize(raw: RawItem, ctx: NormalizeContext) {
    return toItem(raw, ctx)
  },
}
