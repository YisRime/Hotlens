export interface TopicHitLimit<T> {

  readonly shown: readonly T[]

  readonly matched: number
}

export function limitTopicHits<T>(matches: readonly T[], limit: number): TopicHitLimit<T> {

  const safeLimit = Math.max(1, Math.floor(limit))
  return {
    shown: matches.slice(0, safeLimit),
    matched: matches.length,
  }
}

export function topicHitsNote(matched: number, limit: number): string | null {
  const safeLimit = Math.max(1, Math.floor(limit))
  return matched > safeLimit
    ? '命中 ' + String(matched) + ' 个，这里显示前 ' + String(safeLimit) + ' 个'
    : null
}
