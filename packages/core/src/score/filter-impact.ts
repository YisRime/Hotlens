export interface ImpactTopic {
  readonly id: string
  readonly title: string
  readonly score: number
}

export interface ImpactFilter {
  readonly kind: 'boost' | 'mute'
  readonly term: string
  readonly weight: number
}

export interface RankChange {
  readonly id: string
  readonly title: string
  readonly fromRank: number
  readonly toRank: number
  readonly delta: number
}

export interface FilterImpact {

  readonly affected: number

  readonly topMovers: readonly RankChange[]
}

export function countTermOccurrences(title: string, term: string): number {
  const needle = term.trim().toLowerCase()
  if (needle === '') return 0
  const haystack = title.toLowerCase()
  let count = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    count += 1
    at = haystack.indexOf(needle, at + needle.length)
  }
  return count
}

export function previewFilterImpact(
  topics: readonly ImpactTopic[],
  filter: ImpactFilter,
  newWeight: number,
  limit = 10,
): FilterImpact {
  const sign = filter.kind === 'boost' ? 1 : -1
  const deltaPerHit = (newWeight - filter.weight) * sign

  const ranked = topics
    .map((topic) => ({
      topic,
      occurrences: countTermOccurrences(topic.title, filter.term),
    }))
    .map((row) => ({
      ...row,
      newScore: row.topic.score + deltaPerHit * row.occurrences,
    }))

  const byScore = (left: { topic: ImpactTopic; newScore: number }, right: { topic: ImpactTopic; newScore: number }): number =>
    right.newScore - left.newScore || (left.topic.id < right.topic.id ? 1 : left.topic.id > right.topic.id ? -1 : 0)

  const before = [...ranked].sort((left, right) => right.topic.score - left.topic.score || (left.topic.id < right.topic.id ? 1 : -1))
  const after = [...ranked].sort(byScore)
  const beforeRank = new Map(before.map((row, index) => [row.topic.id, index + 1]))

  const movers: RankChange[] = after
    .map((row, index) => {
      const fromRank = beforeRank.get(row.topic.id) ?? index + 1
      return {
        id: row.topic.id,
        title: row.topic.title,
        fromRank,
        toRank: index + 1,
        delta: fromRank - (index + 1),
      }
    })
    .filter((change) => change.delta !== 0)
    .sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta) || left.toRank - right.toRank)

  return {
    affected: ranked.filter((row) => row.occurrences > 0).length,
    topMovers: movers.slice(0, limit),
  }
}
