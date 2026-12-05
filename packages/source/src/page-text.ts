import { load } from 'cheerio'

export interface PageDigest {
  readonly title: string
  readonly links: readonly { readonly text: string; readonly url: string }[]
  readonly text: string
}

const MAX_LINKS = 40
const MAX_TEXT_CHARS = 4000

export function digestHtmlPage(html: string, baseUrl?: string): PageDigest {
  const $ = load(html)
  $('script, style, noscript, iframe, svg').remove()
  const title = ($('title').first().text() || $('h1').first().text() || '').replace(/\s+/g, ' ').trim()

  const links: { text: string; url: string }[] = []
  const seen = new Set<string>()
  $('a[href]').each((_, element) => {
    if (links.length >= MAX_LINKS) return
    const href = $(element).attr('href')
    if (href === undefined) return
    const text = $(element).text().replace(/\s+/g, ' ').trim()
    if (text.length < 4 || text.length > 160) return
    let url: URL
    try {
      url = new URL(href, baseUrl !== undefined && baseUrl !== '' ? baseUrl : 'https://example.invalid/')
    } catch {
      return
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return
    if (seen.has(url.href)) return
    seen.add(url.href)
    links.push({ text, url: url.href })
  })

  const text = $('body').text().replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_CHARS)
  return { title, links, text }
}
