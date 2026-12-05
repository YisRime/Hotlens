import { listTagCounts, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

export function runTags(
  database: HotlensDatabase,
  options: { limit: number; json: boolean },
): number {
  const all = listTagCounts(database)
  const shown = all.slice(0, Math.max(1, options.limit))

  if (options.json) {
    printJson(shown)
    return 0
  }

  if (all.length === 0) {
    process.stdout.write('还没有标签。跑一次 `hotlens run` 就有了。\n')
    return 0
  }

  const width = Math.max(...shown.map((entry) => entry.tag.length))
  const lines = ['标签 Top ' + String(shown.length) + '（共 ' + String(all.length) + ' 个）', '']
  for (const entry of shown) {
    lines.push('  ' + entry.tag.padEnd(width) + '  ' + String(entry.count) + ' 条')
  }
  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
