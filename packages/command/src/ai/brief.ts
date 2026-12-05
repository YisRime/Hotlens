import { err, ok, type Result } from '@hotlens/util'

import type { AiFailure, AiProvider } from './provider'

export type BriefFailure = AiFailure | 'bad_format'

const SENSITIVE = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
  /\b1[3-9]\d{9}\b/,
  /\bsk-[A-Za-z0-9]{10,}/,
  /\bghp_[A-Za-z0-9]{10,}/,
  /\bBearer\s+\S+/i,
]
const MIN_CHARS = 40
const MAX_CHARS = 500
const MAX_SUMMARY_CHARS = 160

export interface BriefItem {
  readonly title: string
  readonly summary?: string | null
  readonly sourceName?: string
}

export interface BriefInput {
  readonly title: string
  readonly items: readonly BriefItem[]
}

export async function generateTopicBrief(
  input: BriefInput,
  provider: AiProvider,
): Promise<Result<string, BriefFailure>> {
  if (input.items.length === 0) return err('bad_format', '没有可用的条目标题')
  const lines = input.items.map((item, index) => {
    const summary = (item.summary ?? '').trim().slice(0, MAX_SUMMARY_CHARS)
    const source = item.sourceName === undefined ? '' : '（' + item.sourceName + '）'
    return String(index + 1) + '. ' + item.title + source + (summary === '' ? '' : '：' + summary)
  })
  const prompt =
    '下面是同一事件的多条资讯标题' +
    (input.items.some((item) => (item.summary ?? '').trim() !== '') ? '与摘要' : '') +
    '。请写一段不超过 220 字的中文简报，说明发生了什么、不同来源的侧重点，' +
    '不要编造列表外的信息，不要给链接。只输出一段纯文本。\n\n话题：' +
    input.title +
    '\n' +
    lines.join('\n')
  const result = await provider.complete([
    { role: 'system', content: '你是资讯编辑，只输出一段纯文本简报。' },
    { role: 'user', content: prompt },
  ])
  if (!result.ok) return err(result.code, result.message)

  const text = result.data.text.trim()
  if (text.length < MIN_CHARS || text.length > MAX_CHARS) return err('bad_format', '简报长度越界')
  if (SENSITIVE.some((pattern) => pattern.test(text))) return err('bad_format', '简报含敏感字段')
  return ok(text)
}
