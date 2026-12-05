import { load } from 'cheerio'

export interface OpmlFeed {
  readonly title: string
  readonly xmlUrl: string
  readonly htmlUrl?: string
  readonly category?: string
}

export interface OpmlParseResult {
  readonly feeds: readonly OpmlFeed[]
  readonly skipped: number
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function parseOpml(xml: string): OpmlParseResult {
  const $ = load(xml, { xml: true })
  const feeds: OpmlFeed[] = []
  const seen = new Set<string>()
  let skipped = 0

  $('outline').each((_, element) => {
    const node = $(element)
    const rawUrl = node.attr('xmlUrl')?.trim() ?? ''
    if (rawUrl === '') {

      if (node.children('outline').length === 0 && (node.attr('text') ?? '').trim() !== '') skipped += 1
      return
    }
    if (!isHttpUrl(rawUrl) || seen.has(rawUrl)) {
      skipped += 1
      return
    }
    seen.add(rawUrl)
    const title = node.attr('title')?.trim() || node.attr('text')?.trim() || new URL(rawUrl).hostname
    const htmlUrl = node.attr('htmlUrl')?.trim()
    const parentText = node.parent('outline').first().attr('text')?.trim()
    feeds.push({
      title,
      xmlUrl: rawUrl,
      ...(htmlUrl === undefined || htmlUrl === '' ? {} : { htmlUrl }),
      ...(parentText === undefined || parentText === '' ? {} : { category: parentText }),
    })
  })

  return { feeds, skipped }
}
