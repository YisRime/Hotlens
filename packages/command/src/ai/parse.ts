import { normalizeAiItems, type AiItemCandidate } from '@hotlens/util'
import { digestHtmlPage } from '@hotlens/source'

import type { AiProvider } from './provider'

export interface AiParseReport {
  readonly pageTitle: string
  readonly linkCount: number
  readonly candidates: readonly AiItemCandidate[]
  readonly rejected: number
  readonly diagnostics: readonly string[]
}

export async function extractItemsWithAi(
  html: string,
  baseUrl: string | undefined,
  provider: AiProvider,
): Promise<AiParseReport> {
  const page = digestHtmlPage(html, baseUrl)
  if (page.links.length === 0) {
    return { pageTitle: page.title, linkCount: 0, candidates: [], rejected: 0, diagnostics: ['页面没有可用链接'] }
  }

  const prompt =
    '下面是一个网页的标题与链接列表。只挑出看起来是「独立文章」的条目，' +
    '不要编造列表里没有的 URL。只输出 JSON：' +
    '{"items":[{"title":"...","url":"...","summary":"...","published_at":"..."}]}。' +
    'summary 可省略；published_at 只在页面明确给出时填写。\n\n' +
    '页面标题：' + page.title + '\n' +
    page.links.map((link, index) => String(index + 1) + '. ' + link.text + ' — ' + link.url).join('\n')

  const result = await provider.complete([
    { role: 'system', content: '你是资讯聚合器的页面解析器，只输出严格 JSON。' },
    { role: 'user', content: prompt },
  ])
  if (!result.ok) {
    return {
      pageTitle: page.title,
      linkCount: page.links.length,
      candidates: [],
      rejected: 0,
      diagnostics: ['AI 调用失败：' + result.code],
    }
  }

  let payload: unknown
  try {
    payload = JSON.parse(stripFences(result.data.text))
  } catch {
    return {
      pageTitle: page.title,
      linkCount: page.links.length,
      candidates: [],
      rejected: 0,
      diagnostics: ['AI 返回的不是合法 JSON'],
    }
  }

  const normalized = normalizeAiItems(payload)
  return {
    pageTitle: page.title,
    linkCount: page.links.length,
    candidates: normalized.candidates,
    rejected: normalized.rejected,
    diagnostics: normalized.diagnostics,
  }
}

function stripFences(text: string): string {
  const trimmed = text.trim()
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)
  const body = match?.[1]
  return body === undefined ? trimmed : body
}
