import { countStreamItems, listStreamItems, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

function when(item: { publishedAt: number | null; fetchedAt: number }): string {
  const at = item.publishedAt ?? item.fetchedAt
  return new Date(at * 1000).toLocaleString('zh-CN', { hour12: false })
}

export function runStream(
  database: HotlensDatabase,
  options: {
    limit: number

    offset?: number
    sourceId?: string
    category?: string
    tag?: string
    json: boolean
  },
): number {
  const items = listStreamItems(database, {
    limit: options.limit,
    offset: options.offset ?? 0,
    sourceId: options.sourceId,
    category: options.category,
    tag: options.tag,
  })

  if (options.json) {
    printJson(items)
    return 0
  }

  if (items.length === 0) {
    process.stdout.write('没有条目。跑一次 `hotlens run` 就有了。\n')
    return 0
  }

  const total = countStreamItems(database, {
    sourceId: options.sourceId,
    category: options.category,
    tag: options.tag,
  })
  const filters = [
    options.sourceId === undefined ? null : '源 ' + options.sourceId,
    options.category === undefined ? null : '分类 ' + options.category,
    options.tag === undefined ? null : '标签 ' + options.tag,
  ].filter((part): part is string => part !== null)
  const scope = filters.length === 0 ? '全部原文' : '筛选：' + filters.join(' · ')

  const offsetNote = options.offset !== undefined && options.offset > 0 ? '（从第 ' + String(options.offset + 1) + ' 条起）' : ''
  const lines: string[] = [
    '综合流（' + scope + '）' + offsetNote + '：显示 ' + String(items.length) + ' 条 / 共 ' + String(total) + ' 条',
  ]
  for (const item of items) {
    lines.push(
      '  ' +
        when(item) +
        '  [' +
        item.sourceName +
        '] ' +
        item.title +
        (item.tags.length === 0 ? '' : '  (' + item.tags.join('/') + ')'),
    )
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
