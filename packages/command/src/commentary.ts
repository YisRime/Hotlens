import { err, ok, type Result } from '@hotlens/util'
import type { CommentaryConfig } from '@hotlens/util'
import { resolveSafeUrl } from '@hotlens/source'

import { parseChatCompletion } from './ai/chat-response'

const MAX_COMMENTARY_CHARS = 300

export type CommentaryFailure = 'disabled' | 'commentary_failed'

export async function fetchCommentary(
  titles: readonly string[],
  config: CommentaryConfig,
): Promise<Result<string, CommentaryFailure>> {
  if (!config.enabled || config.endpoint === '' || titles.length === 0) {
    return err('disabled', '未启用点评')
  }

  const safe = await resolveSafeUrl(config.endpoint)
  if (!safe.ok) return err('commentary_failed', '点评端点不合法：' + safe.detail)
  const endpointUrl = safe.url.toString()

  const prompt =
    '下面是一个资讯聚合站今天的热门话题标题。请用一句中文点评今天的整体关注点，' +
    '不超过 60 字，不要罗列标题，不要加引号或前缀。\n\n' +
    titles.map((title, index) => String(index + 1) + '. ' + title).join('\n')

  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (config.api_key !== '') headers.authorization = 'Bearer ' + config.api_key

  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model === '' ? 'local' : config.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 200,
      }),
      signal: AbortSignal.timeout(config.timeout_ms),
    })

    if (!response.ok) {
      return err('commentary_failed', 'HTTP ' + String(response.status))
    }

    const payload: unknown = await response.json()
    const parsed = parseChatCompletion(payload)
    const content = parsed === null ? null : parsed.text
    if (content === null) return err('commentary_failed', '响应里没有 choices[0].message.content')

    const text = content.replace(/\s+/g, ' ').trim()
    if (text === '') return err('commentary_failed', '点评内容为空')
    return ok(text.length > MAX_COMMENTARY_CHARS ? text.slice(0, MAX_COMMENTARY_CHARS) + '…' : text)
  } catch (error) {
    return err('commentary_failed', error instanceof Error ? error.message : String(error))
  }
}
