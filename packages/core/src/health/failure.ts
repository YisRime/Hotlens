export type FailureCategory =
  | 'network'
  | 'rate_limit'
  | 'blocked'
  | 'parse'
  | 'empty'
  | 'internal'
  | 'unknown'

export interface FailureClass {
  readonly category: FailureCategory

  readonly label: string

  readonly hint: string
}

const CLASS_TEXT = {
  network: { label: '网络/服务端', hint: '检查网络连通性、超时设置或源站状态' },
  rate_limit: { label: '限流', hint: '降低频率或退避后重试，别急着禁用' },
  blocked: { label: '封禁/拒绝', hint: '换 UA 通常无效；连续失败考虑下线' },
  parse: { label: '解析/结构变更', hint: '对照 fixture 检查页面结构或字段是否变了' },
  empty: { label: '内容为空', hint: '确认源是否仍有更新；连续为空考虑下线' },
  internal: { label: '适配器缺陷', hint: '看 run_sources 的异常信息并修适配器' },
  unknown: { label: '未知', hint: '看 message 原文，必要时补分类规则' },
} satisfies Record<FailureCategory, { label: string; hint: string }>

const CODE_TO_CATEGORY = new Map<string, FailureCategory>([
  ['timeout', 'network'],
  ['network', 'network'],
  ['http_error', 'network'],
  ['rate_limit', 'rate_limit'],
  ['blocked', 'blocked'],
  ['parse_error', 'parse'],
  ['empty', 'empty'],
  ['internal', 'internal'],
])

const MESSAGE_PATTERNS: readonly { pattern: RegExp; category: FailureCategory }[] = [
  { pattern: /HTTP 429|too many requests|rate.?limit/i, category: 'rate_limit' },
  { pattern: /HTTP (401|403)|forbidden|unauthorized/i, category: 'blocked' },
  { pattern: /HTTP 5\d\d|ECONN|ENOTFOUND|ETIMEDOUT|fetch failed|请求失败|超时|timeout/i, category: 'network' },
  { pattern: /parse|JSON|XML|selector|结构|解析/i, category: 'parse' },
  { pattern: /empty|没有(条目|内容)|0 条/i, category: 'empty' },
]

export function classifySourceFailure(
  code: string | null | undefined,
  message: string | null | undefined,
): FailureClass {
  const fromCode = code === null || code === undefined ? undefined : CODE_TO_CATEGORY.get(code)
  if (fromCode !== undefined) {
    return { category: fromCode, ...CLASS_TEXT[fromCode] }
  }

  const text = message ?? ''
  for (const entry of MESSAGE_PATTERNS) {
    if (entry.pattern.test(text)) {
      return { category: entry.category, ...CLASS_TEXT[entry.category] }
    }
  }
  return { category: 'unknown', ...CLASS_TEXT.unknown }
}

export function countFailureCategories(
  failures: readonly { code: string | null; message: string | null }[],
): Record<FailureCategory, number> {
  const counts = {
    network: 0,
    rate_limit: 0,
    blocked: 0,
    parse: 0,
    empty: 0,
    internal: 0,
    unknown: 0,
  } satisfies Record<FailureCategory, number>
  for (const failure of failures) {
    counts[classifySourceFailure(failure.code, failure.message).category] += 1
  }
  return counts
}
