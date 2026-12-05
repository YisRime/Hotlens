import { renderOpml, type OpmlSource } from '@hotlens/core'
import { listCategories, listSourcesWithCounts, listTagCounts } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { listCollections } from '../../src/collections'
import { siteUrl } from '../../src/site-url'

export const dynamic = 'force-static'

export function GET(): Response {
  const database = getDatabase()
  const base = siteUrl()
  const entries: OpmlSource[] = [
    { name: 'HotLens · 全部话题', url: base + '/feed.xml', category: '综合' },
    { name: 'HotLens · 综合流（原文）', url: base + '/stream/feed.xml', category: '综合' },
    { name: 'HotLens · 日报', url: base + '/digests/feed.xml', category: '综合' },
    { name: 'HotLens · 周报', url: base + '/digests/weekly/feed.xml', category: '综合' },
  ]

  for (const collection of listCollections(database)) {
    entries.push({
      name: '专题 · ' + collection.name,
      url: base + '/collections/' + collection.slug + '/feed.xml',
      category: '专题订阅',
    })
  }

  for (const category of listCategories(database)) {
    entries.push({
      name: '分类 · ' + category.slug,
      url: base + '/category/' + category.slug + '/feed.xml',
      category: '分类订阅',
    })
  }

  const TAG_FEED_LIMIT = 30
  const allTags = listTagCounts(database)
  for (const entry of allTags.slice(0, TAG_FEED_LIMIT)) {
    entries.push({
      name: '标签 · ' + entry.tag,
      url: base + '/tags/' + encodeURIComponent(entry.tag) + '/feed.xml',
      category: '标签订阅',
    })
  }

  if (allTags.length > TAG_FEED_LIMIT) {
    entries.push({
      name: '标签 · 全部（还有 ' + String(allTags.length - TAG_FEED_LIMIT) + ' 个未列出）',
      url: base + '/tags',
      category: '标签订阅',
    })
  }

  for (const source of listSourcesWithCounts(database)) {
    entries.push({
      name: source.name,
      url: base + '/source/' + source.id + '/feed.xml',
      category: '单源订阅',
    })
  }

  return new Response(renderOpml(entries, 'HotLens · 热镜'), {
    headers: { 'content-type': 'text/x-opml; charset=utf-8' },
  })
}
