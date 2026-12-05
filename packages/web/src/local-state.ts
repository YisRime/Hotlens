export const LOCAL_STATE_KEYS = [
  'hotlens.readTopics',
  'hotlens.readItems',
  'hotlens.savedTopics',
  'hotlens.savedSearches',
  'hotlens.personalization',
  'hotlens.density',
  'hotlens.theme',
] as const

export interface LocalStateBundle {
  readonly version: 1
  readonly exportedAt: number
  readonly values: Readonly<Record<string, string>>
}

export function collectLocalState(read: (key: string) => string | null, now = Date.now()): LocalStateBundle {
  const values: Record<string, string> = {}
  for (const key of LOCAL_STATE_KEYS) {
    const value = read(key)
    if (value !== null) values[key] = value
  }
  return { version: 1, exportedAt: Math.floor(now / 1000), values }
}

export function parseLocalState(raw: string):
  | { readonly ok: true; readonly bundle: LocalStateBundle }
  | { readonly ok: false; readonly message: string } {
  if (raw.length > 1_000_000) return { ok: false, message: '文件过大（上限 1 MB）' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, message: '不是合法 JSON' }
  }
  if (typeof parsed !== 'object' || parsed === null) return { ok: false, message: '顶层必须是对象' }
  const record = parsed as { version?: unknown; values?: unknown }
  if (record.version !== 1) return { ok: false, message: '不支持的版本' }
  if (typeof record.values !== 'object' || record.values === null || Array.isArray(record.values)) {
    return { ok: false, message: 'values 必须是对象' }
  }
  const values: Record<string, string> = {}
  for (const key of LOCAL_STATE_KEYS) {
    const value = (record.values as Record<string, unknown>)[key]
    if (value === undefined) continue
    if (typeof value !== 'string') return { ok: false, message: key + ' 必须是字符串' }
    values[key] = value
  }
  return { ok: true, bundle: { version: 1, exportedAt: 0, values } }
}

export function applyLocalState(
  bundle: LocalStateBundle,
  write: (key: string, value: string) => void,
): number {
  let applied = 0
  for (const [key, value] of Object.entries(bundle.values)) {
    if (value === '') write(key, '')
    else write(key, value)
    applied += 1
  }
  return applied
}
