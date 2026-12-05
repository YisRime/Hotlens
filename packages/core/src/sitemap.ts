import { escapeXml } from './rss/feed'

export interface SitemapEntry {

  readonly loc: string

  readonly lastmod?: number
}

function toW3cDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString()
}

export function renderSitemap(entries: readonly SitemapEntry[]): string {
  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')

  for (const entry of entries) {
    lines.push('  <url>')
    lines.push('    <loc>' + escapeXml(entry.loc) + '</loc>')
    if (entry.lastmod !== undefined) {
      lines.push('    <lastmod>' + toW3cDate(entry.lastmod) + '</lastmod>')
    }
    lines.push('  </url>')
  }

  lines.push('</urlset>')
  return lines.join('\n') + '\n'
}

export function renderRobots(siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '')
  return ['User-agent: *', 'Allow: /', '', 'Sitemap: ' + base + '/sitemap.xml', ''].join('\n')
}
