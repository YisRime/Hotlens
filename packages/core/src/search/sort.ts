export interface RecencyFields {

  readonly fetchedAt: number

  readonly publishedAt?: number | null

  readonly id?: string
}

export function sortHitsByRecency<T extends RecencyFields>(hits: readonly T[]): T[] {
  return [...hits].sort(
    (a, b) =>
      b.fetchedAt - a.fetchedAt ||
      (b.publishedAt ?? 0) - (a.publishedAt ?? 0) ||
      (a.id ?? '').localeCompare(b.id ?? ''),
  )
}

export interface RelevanceFields {
  readonly title: string

  readonly summary: string | null
  readonly fetchedAt: number
}

export type TitleRank = 3 | 2 | 1

export function titleRelevance(title: string, query: string): TitleRank {
  const needle = query.trim().toLowerCase()

  if (needle === '') return 1
  const lowered = title.toLowerCase()
  if (lowered.startsWith(needle)) return 3
  return lowered.includes(needle) ? 2 : 1
}

export function sortHitsByRelevance<T extends RelevanceFields>(
  hits: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase()
  const scored = hits.map((hit) => ({ hit, rank: titleRelevance(hit.title, needle) }))
  scored.sort((a, b) => b.rank - a.rank || b.hit.fetchedAt - a.hit.fetchedAt)
  return scored.map((entry) => entry.hit)
}
