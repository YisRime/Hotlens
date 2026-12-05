import { isWithinRange, type TimeRange } from '@hotlens/core'

export const SAVED_SEARCHES_KEY = 'hotlens.savedSearches'
export const SAVED_SEARCH_LIMIT = 20

export interface SavedSearch {
  readonly id: string
  readonly name: string
  readonly query: string
  readonly category: string | null
  readonly sourceId: string | null
  readonly tag: string | null
  readonly range: TimeRange | null
  readonly createdAt: number
  readonly lastSeenAt: number
}

export interface SavedSearchEntry {
  readonly title: string
  readonly summary: string
  readonly sourceId: string
  readonly category: string
  readonly tags: readonly string[]
  readonly fetchedAt: number
}

export function savedSearchHref(search: SavedSearch): string {
  const params = new URLSearchParams()
  if (search.query !== '') params.set('q', search.query)
  if (search.category !== null) params.set('category', search.category)
  if (search.sourceId !== null) params.set('source', search.sourceId)
  if (search.tag !== null) params.set('tag', search.tag)
  if (search.range !== null) params.set('range', search.range)
  const query = params.toString()
  return query === '' ? '/search' : '/search?' + query
}

export function defaultSearchName(input: {
  query: string
  category: string | null
  sourceId: string | null
  tag: string | null
}): string {
  if (input.query !== '') return input.query
  if (input.tag !== null) return '标签：' + input.tag
  if (input.category !== null) return '分类：' + input.category
  if (input.sourceId !== null) return '来源：' + input.sourceId
  return '全部'
}

export function addSavedSearch(
  list: readonly SavedSearch[],
  search: SavedSearch,
): SavedSearch[] {
  const exists = list.some(
    (item) =>
      item.query === search.query &&
      item.category === search.category &&
      item.sourceId === search.sourceId &&
      item.tag === search.tag &&
      item.range === search.range,
  )
  if (exists) return [...list]
  return [search, ...list].slice(0, SAVED_SEARCH_LIMIT)
}

export function removeSavedSearch(list: readonly SavedSearch[], id: string): SavedSearch[] {
  return list.filter((item) => item.id !== id)
}

export function markSearchSeen(
  list: readonly SavedSearch[],
  id: string,
  now: number,
): SavedSearch[] {
  return list.map((item) => (item.id === id ? { ...item, lastSeenAt: now } : item))
}

export function countNewMatches(
  entries: readonly SavedSearchEntry[],
  search: SavedSearch,
  now: number,
): number {
  const needle = search.query.trim().toLowerCase()
  let count = 0
  for (const entry of entries) {
    if (entry.fetchedAt <= search.lastSeenAt) continue
    if (!isWithinRange(entry.fetchedAt, search.range, now)) continue
    if (search.category !== null && entry.category !== search.category) continue
    if (search.sourceId !== null && entry.sourceId !== search.sourceId) continue
    if (search.tag !== null && !entry.tags.includes(search.tag)) continue
    if (needle !== '') {
      const haystack = (entry.title + '\n' + entry.summary).toLowerCase()
      if (!haystack.includes(needle)) continue
    }
    count += 1
  }
  return count
}

export function loadSavedSearches(storage: Pick<Storage, 'getItem'>): SavedSearch[] {
  try {
    const raw = storage.getItem(SAVED_SEARCHES_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isSavedSearch)
  } catch {
    return []
  }
}

export function storeSavedSearches(
  storage: Pick<Storage, 'setItem'>,
  list: readonly SavedSearch[],
): void {
  try {
    storage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(list))
  } catch {
    return
  }
}

function isSavedSearch(value: unknown): value is SavedSearch {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.query === 'string' &&
    (item.category === null || typeof item.category === 'string') &&
    (item.sourceId === null || typeof item.sourceId === 'string') &&
    (item.tag === null || typeof item.tag === 'string') &&
    (item.range === null || item.range === '1d' || item.range === '7d' || item.range === '30d') &&
    typeof item.createdAt === 'number' &&
    typeof item.lastSeenAt === 'number'
  )
}
