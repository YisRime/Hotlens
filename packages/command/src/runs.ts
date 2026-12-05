import { listRuns, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

const STATUS_LABELS = new Map([
  ['ok', '无失败'],
  ['partial', '部分成功'],
  ['failed', '全失败'],
])

const TRIGGER_LABELS = new Map([
  ['cron', '定时任务'],
  ['manual', '手动'],
  ['cli', '命令行'],
])

function padDisplay(text: string, width: number): string {
  let visible = 0
  for (const char of text) {
    visible += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(char) ? 2 : 1
  }
  return text + ' '.repeat(Math.max(0, width - visible))
}

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export function runRuns(database: HotlensDatabase, options: { limit: number; json: boolean }): number {
  const runs = listRuns(database, options.limit)

  if (options.json) {
    printJson(runs)
    return 0
  }

  if (runs.length === 0) {
    process.stdout.write('还没有抓取记录。先跑一轮 `hotlens run`。\n')
    return 0
  }

  const lines: string[] = []
  lines.push('id    开始时间              触发      状态        条目  话题  耗时')
  for (const run of runs) {
    const duration =
      run.finishedAt === null ? '进行中' : String(run.finishedAt - run.startedAt) + 's'
    lines.push(
      String(run.id).padEnd(5) +
        formatTime(run.startedAt).padEnd(21) +
        padDisplay(TRIGGER_LABELS.get(run.trigger) ?? run.trigger, 10) +
        padDisplay(STATUS_LABELS.get(run.status) ?? run.status, 10) +
        String(run.itemCount).padStart(5) +
        String(run.topicCount).padStart(6) +
        '  ' +
        duration,
    )
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
