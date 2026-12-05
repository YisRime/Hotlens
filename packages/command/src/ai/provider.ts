import { err, ok, type Result } from '@hotlens/util'
import type { AiConfig } from '@hotlens/util'
import { resolveSafeUrl } from '@hotlens/source'

import { parseChatCompletion } from './chat-response'

export type AiFailure =
  | 'disabled'
  | 'budget_calls'
  | 'budget_tokens'
  | 'timeout'
  | 'rate_limit'
  | 'http_error'
  | 'network'
  | 'bad_response'

export interface AiMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
}

export interface AiCompletion {
  readonly text: string

  readonly tokens: number
  readonly cached: boolean
}

export interface AiUsage {
  readonly calls: number
  readonly tokens: number
  readonly cachedHits: number
}

export interface AiProvider {
  complete(messages: readonly AiMessage[]): Promise<Result<AiCompletion, AiFailure>>
  usage(): AiUsage
}

const CACHE_LIMIT = 200

export function createAiProvider(config: AiConfig): AiProvider {
  const cache = new Map<string, string>()
  let calls = 0
  let tokens = 0
  let cachedHits = 0

  return {
    async complete(messages) {
      if (!config.enabled || config.endpoint.trim() === '' || messages.length === 0) {
        return err('disabled', 'AI 未启用或未配置端点')
      }
      const safe = await resolveSafeUrl(config.endpoint)
      if (!safe.ok) {
        return err('disabled', 'AI 端点不合法：' + safe.detail)
      }
      const endpointUrl = safe.url.toString()

      const key = JSON.stringify({ model: config.model, messages })
      const hit = cache.get(key)
      if (hit !== undefined) {
        cachedHits += 1
        return ok({ text: hit, tokens: 0, cached: true })
      }

      if (calls >= config.max_calls_per_run) {
        return err('budget_calls', '本次运行已达到 AI 调用上限 ' + String(config.max_calls_per_run))
      }

      calls += 1
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (config.api_key !== '') headers.authorization = 'Bearer ' + config.api_key

      try {
        const response = await fetch(endpointUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.model === '' ? 'local' : config.model,
            messages,
            temperature: 0.2,
          }),
          signal: AbortSignal.timeout(config.timeout_ms),
        })

        if (response.status === 429) return err('rate_limit', 'HTTP 429')
        if (!response.ok) return err('http_error', 'HTTP ' + String(response.status))

        let payload: unknown
        try {
          payload = await response.json()
        } catch {
          return err('bad_response', '响应不是合法 JSON')
        }

        const parsed = parseChatCompletion(payload)
        if (parsed === null) return err('bad_response', '响应里没有 choices[0].message.content')

        const spent = parsed.tokens ?? estimateTokens(messages, parsed.text)
        tokens += spent
        if (tokens > config.max_tokens_per_run) {
          return err('budget_tokens', '本次运行 token 预算已用完（' + String(tokens) + '）')
        }

        if (cache.size >= CACHE_LIMIT) {
          const oldest = cache.keys().next()
          if (!oldest.done) cache.delete(oldest.value)
        }
        cache.set(key, parsed.text)
        return ok({ text: parsed.text, tokens: spent, cached: false })
      } catch (error) {
        if (isTimeout(error)) return err('timeout', 'AI 请求超时')
        return err('network', error instanceof Error ? error.message : String(error))
      }
    },

    usage() {
      return { calls, tokens, cachedHits }
    },
  }
}

function estimateTokens(messages: readonly AiMessage[], text: string): number {
  const chars = messages.reduce((sum, message) => sum + message.content.length, 0) + text.length
  return Math.max(1, Math.ceil(chars / 4))
}

function isTimeout(error: unknown): boolean {
  if (error instanceof Error) {
    return error.name === 'TimeoutError' || error.name === 'AbortError' || /timeout/i.test(error.message)
  }
  return false
}
