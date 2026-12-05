import {
  countPushedDigests,
  getLibraryTotals,
  listSourceContribution,
  getTopicLifecycle,
  listDailyStats,
  type HotlensDatabase,
} from '@hotlens/database'

import { printJson } from './output'

const RUN_STATUS_LABELS = ['无失败', '部分成功', '全失败'] as const

function formatTime(unixSeconds: number | null): string {
  if (unixSeconds === null) return '从未'
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

function pad(value: number, width = 8): string {
  return String(value).padStart(width)
}

export function runStats(
  database: HotlensDatabase,
  options: { days: number; json: boolean },
): number {
  const totals = getLibraryTotals(database)

  const contributions = listSourceContribution(database, 5)
  const lifecycle = getTopicLifecycle(database)

  const digestPush = { pushed: countPushedDigests(database), total: totals.digests }
  const days = listDailyStats(database, options.days)

  if (options.json) {
    printJson({ totals, lifecycle, digestPush, days, sourceContribution: contributions })
    return 0
  }

  const lines: string[] = []
  lines.push('库概览')
  lines.push('  条目          ' + pad(totals.items))
  lines.push('  话题（活跃）  ' + pad(totals.topics))
  lines.push('  源            ' + pad(totals.sources) + '（启用 ' + String(totals.enabledSources) + '）')
  lines.push('  日报          ' + pad(totals.digests))
  lines.push('  日报推送      ' + String(digestPush.pushed) + ' / ' + String(digestPush.total) + ' 份')
  lines.push(
    '  运行          ' +
      pad(totals.runs) +
      '（' +
      RUN_STATUS_LABELS[0] +
      ' ' +
      String(totals.okRuns) +
      ' / ' +
      RUN_STATUS_LABELS[1] +
      ' ' +
      String(totals.partialRuns) +
      ' / ' +
      RUN_STATUS_LABELS[2] +
      ' ' +
      String(totals.failedRuns) +
      '）',
  )
  lines.push('  上次运行      ' + formatTime(totals.lastRunAt))
  lines.push('  上次抓到数据  ' + formatTime(totals.lastDataAt))
  lines.push('')
  lines.push('')
  lines.push('各源贡献（按参与话题数，前 ' + String(contributions.length) + '）')
  for (const row of contributions) {
    lines.push(
      '  ' +
        row.sourceName.padEnd(20) +
        ' 条目 ' +
        pad(row.itemCount) +
        '  参与话题 ' +
        pad(row.topicCount),
    )
  }

  lines.push('话题生命周期')
  lines.push(
    '  活跃 ' +
      String(lifecycle.active) +
      ' · 退场 ' +
      String(lifecycle.faded) +
      ' · 平均存活 ' +
      (lifecycle.avgLifetimeHours === null ? '—' : lifecycle.avgLifetimeHours.toFixed(1) + ' 小时'),
  )
  lines.push('')
  lines.push('最近 ' + String(options.days) + ' 天')
  if (days.length === 0) {
    lines.push('  这段时间没有运行记录')
  } else {
    for (const day of days) {
      lines.push(
        '  ' +
          day.day +
          '  跑 ' +
          String(day.runs) +
          ' 轮（成功 ' +
          String(day.okRuns) +
          '）  入 ' +
          String(day.items) +
          ' 条 / ' +
          String(day.topics) +
          ' 话题',
      )
    }
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
