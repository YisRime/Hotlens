export interface RssItem {
  readonly title: string
  readonly link: string
  readonly description: string

  readonly pubDate: string

  readonly guid: string

  readonly platforms: readonly string[]

  readonly tags?: readonly string[]
}

export interface RssFeedInput {
  readonly title: string
  readonly link: string
  readonly description: string
  readonly lastBuildDate: string
  readonly items: readonly RssItem[]
}

const MS_PER_SECOND = 1000

export function toRfc822(unixSeconds: number): string {
  return new Date(unixSeconds * MS_PER_SECOND).toUTCString()
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function line(indent: number, text: string): string {
  return '  '.repeat(indent) + text
}

export function renderRssFeed(input: RssFeedInput): string {
  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">')
  lines.push(line(1, '<channel>'))
  lines.push(line(2, '<title>' + escapeXml(input.title) + '</title>'))
  lines.push(line(2, '<link>' + escapeXml(input.link) + '</link>'))
  lines.push(line(2, '<description>' + escapeXml(input.description) + '</description>'))
  lines.push(line(2, '<lastBuildDate>' + escapeXml(input.lastBuildDate) + '</lastBuildDate>'))

  for (const item of input.items) {
    lines.push(line(2, '<item>'))
    lines.push(line(3, '<title>' + escapeXml(item.title) + '</title>'))
    lines.push(line(3, '<link>' + escapeXml(item.link) + '</link>'))
    lines.push(line(3, '<description>' + escapeXml(item.description) + '</description>'))
    lines.push(line(3, '<pubDate>' + escapeXml(item.pubDate) + '</pubDate>'))
    lines.push(line(3, '<guid isPermaLink="true">' + escapeXml(item.guid) + '</guid>'))
    for (const platform of item.platforms) {
      lines.push(line(3, '<category>' + escapeXml(platform) + '</category>'))
    }
    for (const tag of item.tags ?? []) {
      lines.push(line(3, '<category domain="tag">' + escapeXml(tag) + '</category>'))
    }
    lines.push(line(2, '</item>'))
  }

  lines.push(line(1, '</channel>'))
  lines.push('</rss>')
  return lines.join('\n')
}
