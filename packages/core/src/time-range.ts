export const TIME_RANGES = ['1d', '7d', '30d'] as const

export type TimeRange = (typeof TIME_RANGES)[number]

const RANGE_SECONDS: Record<TimeRange, number> = {
  '1d': 24 * 3600,
  '7d': 7 * 24 * 3600,
  '30d': 30 * 24 * 3600,
}

export function parseTimeRange(raw: string | null | undefined): TimeRange | null {
  if (raw === null || raw === undefined) return null
  return (TIME_RANGES as readonly string[]).includes(raw) ? (raw as TimeRange) : null
}

export function isWithinRange(at: number, range: TimeRange | null, now: number): boolean {
  if (range === null) return true
  return now - at <= RANGE_SECONDS[range]
}

export function rangeCutoff(range: TimeRange | null, now: number): number | null {
  if (range === null) return null
  return now - RANGE_SECONDS[range]
}

export function utcDayKeyOf(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10)
}
