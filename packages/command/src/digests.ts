import { countStringArray } from '@hotlens/util'
import {
  countDigests,
  countDigestsByWindow,
  countNewTopicsByDigest,
  listDigests,
  listDigestsByWindow,
  type HotlensDatabase,
} from '@hotlens/database'

import { printJson } from './output'

const WINDOWS = ['daily', 'weekly'] as const

export function parseDigestWindow(raw: string | undefined): 'daily' | 'weekly' | null {
  if (raw === undefined) return null
  return (WINDOWS as readonly string[]).includes(raw) ? (raw as 'daily' | 'weekly') : null
}

export function runDigests(
  database: HotlensDatabase,
  options: { limit: number; offset?: number; window: 'daily' | 'weekly' | null; json: boolean },
): number {
  const rows =
    options.window === null
      ? listDigests(database, Math.max(1, options.limit), Math.max(0, options.offset ?? 0))
      : listDigestsByWindow(
          database,
          options.window,
          Math.max(1, options.limit),
          Math.max(0, options.offset ?? 0),
        )

  const shaped = rows.map((row) => ({
    id: row.id,
    window: row.window,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    topicCount: countStringArray(row.topicIds),
    pushedTo: row.pushedTo,
  }))

  const newCounts = countNewTopicsByDigest(database, rows)

  if (options.json) {
    printJson(shaped.map((row) => ({ ...row, newTopics: newCounts.get(row.id) ?? 0 })))
    return 0
  }

  if (shaped.length === 0) {
    process.stdout.write('还没有日报。跑一次 `hotlens digest` 就有了。\n')
    return 0
  }

  const total =
    options.window === null
      ? countDigests(database)
      : countDigestsByWindow(database, options.window)
  const lines: string[] = [
    '日报归档：显示 ' + String(shaped.length) + ' 份 / 共 ' + String(total) + ' 份',
  ]
  for (const row of shaped) {
    const day = new Date(row.endedAt * 1000).toISOString().slice(0, 10)
    const newCount = newCounts.get(row.id) ?? 0
    lines.push(
      '  #' +
        String(row.id).padEnd(4) +
        (row.window === 'weekly' ? '周报' : '日报') +
        ' · ' +
        day +
        ' · ' +
        String(row.topicCount) +
        ' 个话题' +
        (newCount > 0 ? ' · ' + String(newCount) + ' 个新出现' : '') +
        (row.pushedTo === null || row.pushedTo === '' ? '' : ' · 已推送 ' + row.pushedTo),
    )
  }
  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
