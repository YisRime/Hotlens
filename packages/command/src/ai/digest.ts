import { err, ok, type Result } from '@hotlens/util'

import type { AiFailure, AiProvider } from './provider'

export type DigestSummaryFailure = AiFailure | 'bad_format'

const SENSITIVE = [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, /\b1[3-9]\d{9}\b/, /\bsk-[A-Za-z0-9]{10,}/, /\bghp_[A-Za-z0-9]{10,}/, /\bBearer\s+\S+/i]
const MAX_SUMMARY_CHARS = 300
const MAX_TOTAL_CHARS = 600

export async function generateDigestSummary(
  titles: readonly string[],
  provider: AiProvider,
): Promise<Result<string, DigestSummaryFailure>> {
  if (titles.length === 0) return err('bad_format', '没有话题可总结')
  const prompt =
    '下面是资讯站今天的热门话题标题。请写一段不超过 120 字的中文总结，' +
    '并把话题按主题分成 2–4 组。只输出 JSON：' +
    '{"summary":"...","groups":[{"name":"组名","items":["标题1","标题2"]}]}。' +
    '组名不超过 8 字；每组 1–5 条；不要编造列表外的标题。\n\n' +
    titles.map((title, index) => String(index + 1) + '. ' + title).join('\n')
  const result = await provider.complete([
    { role: 'system', content: '你是资讯日报编辑，只输出严格 JSON。' },
    { role: 'user', content: prompt },
  ])
  if (!result.ok) return err(result.code, result.message)

  let parsed: unknown
  try {
    parsed = JSON.parse(result.data.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
  } catch {
    return err('bad_format', '不是合法 JSON')
  }
  if (typeof parsed !== 'object' || parsed === null) return err('bad_format', '不是对象')
  const record = parsed as { summary?: unknown; groups?: unknown }
  if (typeof record.summary !== 'string' || !Array.isArray(record.groups)) return err('bad_format', '缺少 summary/groups')
  const summary = record.summary.trim()
  if (summary.length < 10 || summary.length > MAX_SUMMARY_CHARS) return err('bad_format', 'summary 长度越界')
  if (record.groups.length < 2 || record.groups.length > 4) return err('bad_format', '分组数不在 2–4')
  if (SENSITIVE.some((pattern) => pattern.test(summary))) return err('bad_format', 'summary 含敏感字段')

  const allowed = new Set(titles)
  const segments: string[] = []
  for (const raw of record.groups) {
    if (typeof raw !== 'object' || raw === null) return err('bad_format', '分组结构不对')
    const group = raw as { name?: unknown; items?: unknown }
    if (typeof group.name !== 'string' || group.name.trim() === '' || group.name.length > 8) return err('bad_format', '组名越界')
    if (!Array.isArray(group.items) || group.items.length < 1 || group.items.length > 5) return err('bad_format', '组内条数越界')
    const items = group.items.filter((item): item is string => typeof item === 'string' && allowed.has(item))
    if (items.length !== group.items.length) return err('bad_format', '组内出现列表外标题')
    segments.push(group.name.trim() + '：' + items.join('、'))
  }

  const text = summary + '（' + segments.join('；') + '）'
  if (text.length > MAX_TOTAL_CHARS) return err('bad_format', '总长度越界')
  if (SENSITIVE.some((pattern) => pattern.test(text))) return err('bad_format', '含敏感字段')
  return ok(text)
}
