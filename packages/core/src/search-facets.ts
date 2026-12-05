import { isWithinRange, type TimeRange } from './time-range'

export interface FacetEntry {
  readonly title: string
  readonly summary: string
  readonly fetchedAt: number
  readonly category: string
  readonly sourceId: string
  readonly tags: readonly string[]
}

export interface FacetOption {
  readonly value: string
  readonly count: number
}

export interface FacetFilters {
  readonly keyword: string
  readonly category: string | null
  readonly sourceId: string | null
  readonly tag: string | null
  readonly range: TimeRange | null

  readonly now: number
}

export function rankByCount(counts: Map<string, number>): FacetOption[] {
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
}

export function computeFacetCounts(
  entries: readonly FacetEntry[],
  filters: FacetFilters,
): { categories: FacetOption[]; sources: FacetOption[]; tags: FacetOption[] } {

  const category = filters.category === '' ? null : filters.category
  const sourceId = filters.sourceId === '' ? null : filters.sourceId
  const tag = filters.tag === '' ? null : filters.tag
  const needle = filters.keyword.trim().toLowerCase()
  const base = entries.filter(
    (entry) =>
      (needle === '' ||
        entry.title.toLowerCase().includes(needle) ||
        entry.summary.toLowerCase().includes(needle)) &&
      isWithinRange(entry.fetchedAt, filters.range, filters.now),
  )

  const finish = (counts: Map<string, number>, ownValue: string | null): FacetOption[] => {
    if (ownValue !== null && !counts.has(ownValue)) counts.set(ownValue, 0)
    return rankByCount(counts)
  }

  const categoryCounts = new Map<string, number>()
  const sourceCounts = new Map<string, number>()
  const tagCounts = new Map<string, number>()
  for (const entry of base) {

    const byCategory = category === null || entry.category === category
    const bySource = sourceId === null || entry.sourceId === sourceId
    const byTag = tag === null || entry.tags.includes(tag)

    if (bySource && byTag) categoryCounts.set(entry.category, (categoryCounts.get(entry.category) ?? 0) + 1)
    if (byCategory && byTag) sourceCounts.set(entry.sourceId, (sourceCounts.get(entry.sourceId) ?? 0) + 1)
    if (byCategory && bySource) {
      for (const value of entry.tags) {
        tagCounts.set(value, (tagCounts.get(value) ?? 0) + 1)
      }
    }
  }

  return {
    categories: finish(categoryCounts, category),
    sources: finish(sourceCounts, sourceId),
    tags: finish(tagCounts, tag),
  }
}
