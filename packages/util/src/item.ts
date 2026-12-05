import { z } from 'zod'

import { err, ok, type Result } from './result'

export const SourceKindSchema = z.enum(['hotlist', 'rss', 'api'])
export type SourceKind = z.infer<typeof SourceKindSchema>

export const TITLE_MAX_LENGTH = 300

export const SUMMARY_MAX_LENGTH = 500

export const RAW_SUMMARY_MAX_LENGTH = SUMMARY_MAX_LENGTH * 4

export const FINGERPRINT_PATTERN = /^[0-9a-f]{16}$/

export const ItemMetricsSchema = z.object({
  heat: z.number().finite().nonnegative().optional(),
  rank: z.number().int().positive().optional(),
  comments: z.number().int().nonnegative().optional(),

  heatNorm: z.number().finite().min(0).max(1).optional(),
})
export type ItemMetrics = z.infer<typeof ItemMetricsSchema>

export const AttachmentSchema = z.object({
  url: z.string().min(1),
  type: z.string().min(1).optional(),
  size: z.number().int().nonnegative().optional(),
})
export type Attachment = z.infer<typeof AttachmentSchema>

export function parseAttachments(value: string | null | undefined): Attachment[] {
  if (value === null || value === undefined || value.trim() === '') return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => AttachmentSchema.safeParse(entry))
      .filter((result) => result.success)
      .map((result) => result.data)
  } catch {
    return []
  }
}

export const RawItemSchema = z.object({
  sourceId: z.string().min(1),
  externalId: z.string().min(1).optional(),
  title: z.string().min(1).max(TITLE_MAX_LENGTH),
  url: z.string().min(1),
  summary: z.string().max(RAW_SUMMARY_MAX_LENGTH).optional(),
  publishedAt: z.number().int().positive().optional(),
  metrics: ItemMetricsSchema.optional(),
  tags: z.array(z.string().min(1)).max(20).optional(),

  attachments: z.array(AttachmentSchema).max(10).optional(),
})
export type RawItem = z.infer<typeof RawItemSchema>

export const ItemSchema = z.object({
  sourceId: z.string().min(1),
  externalId: z.string().min(1),
  title: z.string().min(1).max(TITLE_MAX_LENGTH),
  url: z.url(),
  urlRaw: z.string().min(1),
  summary: z.string().max(SUMMARY_MAX_LENGTH).optional(),
  publishedAt: z.number().int().positive(),
  fetchedAt: z.number().int().positive(),
  metrics: ItemMetricsSchema.optional(),
  tags: z.array(z.string().min(1)).max(20).optional(),
  attachments: z.array(AttachmentSchema).max(10).optional(),
})
export type Item = z.infer<typeof ItemSchema>

export const StoredItemSchema = ItemSchema.extend({
  fingerprint: z.string().regex(FINGERPRINT_PATTERN),
})
export type StoredItem = z.infer<typeof StoredItemSchema>

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ')
}

export function parseRawItem(input: unknown): Result<RawItem> {
  const parsed = RawItemSchema.safeParse(input)
  return parsed.success ? ok(parsed.data) : err('parse_error', formatIssues(parsed.error))
}

export function parseItem(input: unknown): Result<Item> {
  const parsed = ItemSchema.safeParse(input)
  return parsed.success ? ok(parsed.data) : err('parse_error', formatIssues(parsed.error))
}
