export function parseStringArray(raw: string | null): string[] {
  if (raw === null || raw === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter((value): value is string => typeof value === 'string')
}

export function countStringArray(raw: string | null): number {
  return parseStringArray(raw).length
}
