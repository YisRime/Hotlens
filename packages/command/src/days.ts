import { findDigestIdForDay, listTopicDays, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

export function runDays(
  database: HotlensDatabase,
  options: { limit: number; offset?: number; json: boolean },
): number {
  const allDays = listTopicDays(database)
  const offset = Math.max(0, options.offset ?? 0)
  const days = allDays.slice(offset, offset + Math.max(1, options.limit))
  const allTopics = allDays.reduce((sum, entry) => sum + entry.topicCount, 0)

  const digestIdByDay = new Map(
    days.map((entry) => [entry.day, findDigestIdForDay(database, entry.day)] as const),
  )
  const shaped = days.map((entry) => ({
    ...entry,
    digestId: digestIdByDay.get(entry.day) ?? null,
  }))

  if (options.json) {
    printJson(shaped)
    return 0
  }

  if (days.length === 0) {
    process.stdout.write('还没有话题。跑一次 `hotlens run` 就有了。\n')
    return 0
  }

  const lines: string[] = [
    '每日归档：显示 ' +
      String(days.length) +
      ' 天 / 共 ' +
      String(allDays.length) +
      ' 天 / ' +
      String(allTopics) +
      ' 个话题',
  ]

  let currentMonth = ''
  for (const entry of shaped) {
    const month = entry.day.slice(0, 7)
    if (month !== currentMonth) {

      const inMonth = days.filter((candidate) => candidate.day.startsWith(month))
      const monthTopics = inMonth.reduce((sum, candidate) => sum + candidate.topicCount, 0)
      lines.push('')
      lines.push(month + '  ' + String(inMonth.length) + ' 天 / ' + String(monthTopics) + ' 个话题')
      currentMonth = month
    }
    const digestNote =
      entry.digestId === null ? '' : '  · 日报 #' + String(entry.digestId)
    lines.push('  ' + entry.day + '  ' + String(entry.topicCount) + ' 个话题' + digestNote)
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
