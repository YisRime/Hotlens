import { listCategories, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

export function runCategories(database: HotlensDatabase, options: { json: boolean }): number {
  const categories = listCategories(database)

  if (options.json) {
    printJson(categories)
    return 0
  }

  if (categories.length === 0) {
    process.stdout.write('还没有分类。跑一次 `hotlens run` 就有了。\n')
    return 0
  }

  const lines: string[] = ['分类：' + String(categories.length) + ' 个']
  for (const category of categories) {
    lines.push(
      '  ' +
        category.slug.padEnd(12) +
        String(category.sourceCount) +
        ' 个源 / ' +
        String(category.itemCount) +
        ' 条条目 · 最近更新 ' +
        (category.latestItemAt === null
          ? '还没有条目'
          : new Date(category.latestItemAt * 1000).toLocaleString('zh-CN', { hour12: false })),
    )
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
