import { z } from 'zod'

export const AiItemCandidateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  url: z.string().url(),
  summary: z.string().trim().max(500).optional(),
  published_at: z.union([z.number(), z.string()]).optional(),
})
export type AiItemCandidateInput = z.infer<typeof AiItemCandidateSchema>

export interface AiItemCandidate {
  readonly title: string
  readonly url: string
  readonly summary?: string

  readonly publishedAt?: number
}

export interface AiItemNormalization {
  readonly candidates: readonly AiItemCandidate[]
  readonly rejected: number
  readonly diagnostics: readonly string[]
}

const EARLIEST_SECONDS = 946_684_800
const MAX_ITEMS = 50

export function normalizeAiItems(payload: unknown, now = Math.floor(Date.now() / 1000)): AiItemNormalization {
  const diagnostics: string[] = []
  if (typeof payload !== 'object' || payload === null) {
    return { candidates: [], rejected: 0, diagnostics: ['响应不是对象'] }
  }
  const rawItems = (payload as { items?: unknown }).items
  if (!Array.isArray(rawItems)) {
    return { candidates: [], rejected: 0, diagnostics: ['响应缺少 items 数组'] }
  }
  if (rawItems.length > MAX_ITEMS) diagnostics.push('条目超过 ' + String(MAX_ITEMS) + '，只取前 ' + String(MAX_ITEMS))

  const seen = new Set<string>()
  const candidates: AiItemCandidate[] = []
  let rejected = 0

  for (const raw of rawItems.slice(0, MAX_ITEMS)) {
    const parsed = AiItemCandidateSchema.safeParse(raw)
    if (!parsed.success) {
      rejected += 1
      continue
    }
    let url: URL
    try {
      url = new URL(parsed.data.url)
    } catch {
      rejected += 1
      continue
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      rejected += 1
      continue
    }
    if (seen.has(url.href)) {
      rejected += 1
      continue
    }

    const publishedAt = parsePublishedAt(parsed.data.published_at, now)
    if (parsed.data.published_at !== undefined && publishedAt === undefined) {
      rejected += 1
      continue
    }

    seen.add(url.href)
    candidates.push({
      title: parsed.data.title.trim(),
      url: url.href,
      ...(parsed.data.summary === undefined ? {} : { summary: parsed.data.summary }),
      ...(publishedAt === undefined ? {} : { publishedAt }),
    })
  }

  return { candidates, rejected, diagnostics }
}

function parsePublishedAt(value: number | string | undefined, now: number): number | undefined {
  if (value === undefined) return undefined
  let seconds: number
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined
    seconds = value > 1_000_000_000_000 ? Math.floor(value / 1000) : Math.floor(value)
  } else {
    const millis = Date.parse(value)
    if (!Number.isFinite(millis)) return undefined
    seconds = Math.floor(millis / 1000)
  }
  if (seconds < EARLIEST_SECONDS || seconds > now + 86_400) return undefined
  return seconds
}
