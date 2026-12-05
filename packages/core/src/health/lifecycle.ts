export type SourceLifecycleState = 'active' | 'degraded' | 'paused' | 'retired'

export interface LifecycleInput {
  readonly enabled: boolean
  readonly consecutiveFailures: number
  readonly totalRuns: number
  readonly errorCode: string | null
  readonly lastSuccessAt: number | null
  readonly now: number
}

export interface LifecycleResult {
  readonly state: SourceLifecycleState
  readonly label: string
  readonly reason: string
}

const LABELS: Record<SourceLifecycleState, string> = {
  active: '正常',
  degraded: '降级',
  paused: '暂停',
  retired: '已下线',
}

export const STALE_SUCCESS_SECONDS = 7 * 24 * 3600

export function sourceLifecycle(input: LifecycleInput): LifecycleResult {
  if (!input.enabled) return { state: 'retired', label: LABELS.retired, reason: '已禁用，保留历史但不抓取' }
  if (input.totalRuns === 0) return { state: 'active', label: LABELS.active, reason: '还没有运行记录' }
  if (input.errorCode === 'blocked' && input.consecutiveFailures >= 1) {
    return { state: 'paused', label: LABELS.paused, reason: '被封禁/拒绝，重试无用' }
  }
  if (input.consecutiveFailures >= 3) {
    return {
      state: 'paused',
      label: LABELS.paused,
      reason: '连续失败 ' + String(input.consecutiveFailures) + ' 次',
    }
  }
  if (input.consecutiveFailures >= 1) {
    return {
      state: 'degraded',
      label: LABELS.degraded,
      reason: '连续失败 ' + String(input.consecutiveFailures) + ' 次',
    }
  }
  if (input.lastSuccessAt !== null && input.now - input.lastSuccessAt > STALE_SUCCESS_SECONDS) {
    return { state: 'degraded', label: LABELS.degraded, reason: '超过 7 天没有成功' }
  }
  return { state: 'active', label: LABELS.active, reason: '最近一次成功' }
}
