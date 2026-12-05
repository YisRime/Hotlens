import { parseHeatCount } from '@hotlens/core'
import { SUMMARY_MAX_LENGTH } from '@hotlens/util'

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function truncateSummary(text: string, maxLength: number = SUMMARY_MAX_LENGTH): string {
  const cleaned = stripHtml(text)
  if (cleaned.length <= maxLength) return cleaned
  return cleaned.slice(0, Math.max(0, maxLength - 1)).trimEnd() + '…'
}

export function parseCount(text: string): number | undefined {
  return parseHeatCount(text)
}

export function parseDateToUnixSeconds(text: string): number | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  const milliseconds = Date.parse(trimmed)
  if (Number.isNaN(milliseconds)) return undefined
  return Math.floor(milliseconds / 1000)
}
