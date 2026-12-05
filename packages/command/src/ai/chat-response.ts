export interface ChatCompletionPayload {
  readonly text: string
  readonly tokens: number | null
}

export function parseChatCompletion(payload: unknown): ChatCompletionPayload | null {
  if (typeof payload !== 'object' || payload === null) return null
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || choices.length === 0) return null
  const first = choices[0]
  if (typeof first !== 'object' || first === null) return null
  const message = (first as { message?: unknown }).message
  if (typeof message !== 'object' || message === null) return null
  const content = (message as { content?: unknown }).content
  if (typeof content !== 'string' || content.trim() === '') return null

  const usage = (payload as { usage?: unknown }).usage
  let tokens: number | null = null
  if (typeof usage === 'object' && usage !== null) {
    const total = (usage as { total_tokens?: unknown }).total_tokens
    if (typeof total === 'number' && Number.isFinite(total) && total >= 0) tokens = Math.floor(total)
  }
  return { text: content.trim(), tokens }
}
