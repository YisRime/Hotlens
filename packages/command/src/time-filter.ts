import { parseTimeRange, type TimeRange } from '@hotlens/core'

export type SinceParseResult =
  | { readonly ok: true; readonly data: TimeRange | null }
  | { readonly ok: false; readonly code: string; readonly message: string }

export function parseSinceFlag(raw: string | undefined): SinceParseResult {
  if (raw === undefined) return { ok: true, data: null }
  const parsed = parseTimeRange(raw)
  if (parsed === null) {
    return {
      ok: false,
      code: 'invalid_since',
      message: '--since 只支持 1d / 7d / 30d: ' + raw,
    }
  }
  return { ok: true, data: parsed }
}
