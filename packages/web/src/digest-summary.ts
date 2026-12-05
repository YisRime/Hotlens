export const SUMMARY_CHARS = 160

export function windowLabel(window: string): string {
  return window === 'weekly' ? '周报' : '日报'
}

export function plainSummary(markdown: string): string {
  const lines = markdown.split('\n')
  const parts: string[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const cleaned = trimmed
      .replace(/^>\s*/, '')
      .replace(/^[-*]\s*/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    if (cleaned === '') continue
    parts.push(cleaned)
    if (parts.join(' ').length >= SUMMARY_CHARS) break
  }

  const text = parts.join(' ')
  return text.length <= SUMMARY_CHARS ? text : text.slice(0, SUMMARY_CHARS) + '…'
}
