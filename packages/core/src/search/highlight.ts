export interface HighlightSegment {
  readonly text: string
  readonly match: boolean
}

export function splitHighlight(text: string, query: string): HighlightSegment[] {
  if (text === '') return []
  const tokens = [...new Set(query.toLowerCase().split(/\s+/).filter((token) => token !== ''))]
  if (tokens.length === 0) return [{ text, match: false }]

  tokens.sort((a, b) => b.length - a.length)

  const lower = text.toLowerCase()
  const segments: HighlightSegment[] = []
  let cursor = 0
  while (cursor < text.length) {
    let bestAt = -1
    let bestToken = ''
    for (const token of tokens) {
      const at = lower.indexOf(token, cursor)
      if (at === -1) continue
      if (bestAt === -1 || at < bestAt || (at === bestAt && token.length > bestToken.length)) {
        bestAt = at
        bestToken = token
      }
    }

    if (bestAt === -1) {
      segments.push({ text: text.slice(cursor), match: false })
      break
    }
    if (bestAt > cursor) segments.push({ text: text.slice(cursor, bestAt), match: false })
    segments.push({ text: text.slice(bestAt, bestAt + bestToken.length), match: true })
    cursor = bestAt + bestToken.length
  }

  return segments
}
