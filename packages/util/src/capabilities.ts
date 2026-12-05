import { z } from 'zod'

export const SourceCapabilitiesSchema = z
  .object({
    feed: z.boolean(),
    atom: z.boolean(),
    json_feed: z.boolean(),
    opml: z.boolean(),
    attachments: z.boolean(),
    search: z.boolean(),
    webhook: z.boolean(),
  })
  .partial()

export type SourceCapabilities = z.infer<typeof SourceCapabilitiesSchema>

export const CAPABILITY_LABELS: Readonly<Record<keyof SourceCapabilities, string>> = {
  feed: 'RSS',
  atom: 'Atom',
  json_feed: 'JSON Feed',
  opml: 'OPML',
  attachments: '附件',
  search: '搜索',
  webhook: 'Webhook',
}

export function parseCapabilities(configJson: string | null | undefined): SourceCapabilities {
  if (configJson === null || configJson === undefined || configJson.trim() === '') return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(configJson)
  } catch {
    return {}
  }
  if (typeof parsed !== 'object' || parsed === null) return {}
  const raw = (parsed as { capabilities?: unknown }).capabilities
  const result = SourceCapabilitiesSchema.safeParse(raw)
  return result.success ? result.data : {}
}

export function capabilityLabels(capabilities: SourceCapabilities): string[] {
  return (Object.keys(CAPABILITY_LABELS) as (keyof SourceCapabilities)[])
    .filter((key) => capabilities[key] === true)
    .map((key) => CAPABILITY_LABELS[key])
}
