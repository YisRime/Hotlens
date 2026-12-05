export const AUTO_ENABLE_PER_RUN = 5

export interface AutoEnablePolicy {
  readonly daily: number
  readonly weekly: number
  readonly total: number
}

export const DEFAULT_AUTO_ENABLE_POLICY: AutoEnablePolicy = {
  daily: 10,
  weekly: 30,
  total: 60,
}

export const AUTO_ENABLE_SCORE = 70

export const AUTO_ENABLE_MIN_ITEMS = 5

export interface AutoEnableInput {
  readonly feedUrl: string
  readonly score: number
  readonly itemCount: number
  readonly robotsAllowed: boolean

  readonly licenseHost: string | null

  readonly now: number

  readonly recentAutoEnabledAt: readonly number[]
  readonly totalAutoEnabled: number
}

export type AutoEnableDenial =
  | 'https'
  | 'score'
  | 'items'
  | 'robots'
  | 'license'
  | 'daily_quota'
  | 'weekly_quota'
  | 'total_cap'

export function canAutoEnable(
  input: AutoEnableInput,
  policy: AutoEnablePolicy = DEFAULT_AUTO_ENABLE_POLICY,
): { ok: true } | { ok: false; reason: AutoEnableDenial } {
  if (!input.feedUrl.startsWith('https://')) return { ok: false, reason: 'https' }
  if (input.score < AUTO_ENABLE_SCORE) return { ok: false, reason: 'score' }
  if (input.itemCount < AUTO_ENABLE_MIN_ITEMS) return { ok: false, reason: 'items' }
  if (!input.robotsAllowed) return { ok: false, reason: 'robots' }
  if (input.licenseHost === null || input.licenseHost.trim() === '') return { ok: false, reason: 'license' }

  const dayAgo = input.now - 24 * 3600
  const weekAgo = input.now - 7 * 24 * 3600
  const daily = input.recentAutoEnabledAt.filter((at) => at >= dayAgo).length
  const weekly = input.recentAutoEnabledAt.filter((at) => at >= weekAgo).length
  if (daily >= policy.daily) return { ok: false, reason: 'daily_quota' }
  if (weekly >= policy.weekly) return { ok: false, reason: 'weekly_quota' }
  if (input.totalAutoEnabled >= policy.total) return { ok: false, reason: 'total_cap' }
  return { ok: true }
}

export const AUTO_ENABLE_REASON_TEXT: Readonly<Record<AutoEnableDenial, string>> = {
  https: '不是 HTTPS',
  score: '评分不足',
  items: '条目少于 5 条',
  robots: 'robots 不允许',
  license: '许可未登记',
  daily_quota: '今日自动启用配额已满',
  weekly_quota: '本周自动启用配额已满',
  total_cap: '全库自动启用总量已满',
}
