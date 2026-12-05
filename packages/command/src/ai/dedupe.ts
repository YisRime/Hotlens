import { assessGrayZone, applyAiVerdict, type AiVerdict } from '@hotlens/core'

import type { AiProvider } from './provider'

export interface AiPairReview {
  readonly eligible: boolean
  readonly verdict?: AiVerdict
  readonly diagnostic?: string
}

export function parseAiVerdict(text: string): AiVerdict | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const record = parsed as Record<string, unknown>
  if (typeof record.same !== 'boolean' || typeof record.reason !== 'string') return null
  if (record.reason.length === 0 || record.reason.length > 300) return null
  const confidence = record.confidence
  if (confidence !== 'low' && confidence !== 'medium' && confidence !== 'high') return null
  return { same: record.same, reason: record.reason, confidence }
}

export async function reviewPair(a: string, b: string, provider: AiProvider): Promise<AiPairReview> {
  const zone = assessGrayZone(a, b)
  if (!zone.eligible) return { eligible: false }
  const result = await provider.complete([
    { role: 'system', content: '你是去重复核器。只判断两条标题是否同一事件，输出严格 JSON。' },
    {
      role: 'user',
      content:
        '标题 A：' + a + '\n标题 B：' + b + '\n' +
        '输出 {"same":true|false,"reason":"简短理由","confidence":"low|medium|high"}。' +
        '只有确定是同一事件才填 true；不确定填 false 并说明。',
    },
  ])
  if (!result.ok) return { eligible: true, diagnostic: result.code }
  const verdict = parseAiVerdict(result.data.text)
  if (verdict === null) return { eligible: true, diagnostic: 'bad_response' }
  return { eligible: true, verdict }
}

export interface ReplayRecord {
  readonly a: string
  readonly b: string
  readonly ruleSame: boolean
  readonly verdict: AiVerdict
}

export function replayedDecision(record: ReplayRecord): boolean {
  return applyAiVerdict(record.ruleSame, record.verdict).same
}

export function pairKey(a: string, b: string): string {
  return a <= b ? a + '\u0000' + b : b + '\u0000' + a
}
