export const TRIGGER_LABELS: Record<string, string> = {
  cron: '定时任务',
  manual: '手动',
  cli: '命令行',
}

export const RUN_STATUS_LABELS: Record<string, string> = {
  ok: '无失败',
  partial: '部分成功',
  failed: '全失败',
}

export function labelOf(labels: Record<string, string>, value: string): string {
  return labels[value] ?? value
}
