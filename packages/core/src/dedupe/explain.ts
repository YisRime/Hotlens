import { extractEntities } from './similarity'

export interface ClusterExplanation {

  readonly sharedEntities: readonly string[]

  readonly considered: number
}

const MAX_SHARED = 6

export function explainCluster(titles: readonly string[]): ClusterExplanation {
  if (titles.length < 2) return { sharedEntities: [], considered: titles.length }

  const counts = new Map<string, number>()
  for (const title of titles) {
    for (const entity of extractEntities(title)) {
      counts.set(entity, (counts.get(entity) ?? 0) + 1)
    }
  }

  const shared = [...counts.entries()]
    .filter(([, count]) => count >= 2)

    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, MAX_SHARED)
    .map(([entity]) => entity)

  return { sharedEntities: shared, considered: titles.length }
}
