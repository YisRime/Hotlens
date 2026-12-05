import { cleanTitle } from '../fingerprint/title'

export interface RelatedCandidate {
  readonly id: string
  readonly title: string
  readonly score: number
}

export interface RelatedTopic extends RelatedCandidate {

  readonly sharedEntities: readonly string[]

  readonly ratio: number
}

export interface FindRelatedOptions {

  readonly limit?: number

  readonly minShared?: number

  readonly minRatio?: number
}

function bigrams(title: string): Set<string> {
  const cleaned = cleanTitle(title)
  const result = new Set<string>()
  if (cleaned.length < 2) {
    if (cleaned.length === 1) result.add(cleaned)
    return result
  }
  for (let index = 0; index < cleaned.length - 1; index += 1) {
    result.add(cleaned.slice(index, index + 2))
  }
  return result
}

export function findRelatedTopics(
  current: { readonly title: string; readonly id?: string },
  candidates: readonly RelatedCandidate[],
  options: FindRelatedOptions = {},
): RelatedTopic[] {
  const limit = Math.max(0, options.limit ?? 5)
  const minShared = Math.max(1, options.minShared ?? 3)
  const minRatio = options.minRatio ?? 0.3

  if (limit === 0) return []

  const currentGrams = bigrams(current.title)
  if (currentGrams.size === 0) return []

  const matches: RelatedTopic[] = []

  for (const candidate of candidates) {
    if (candidate.id === current.id) continue

    const candidateGrams = bigrams(candidate.title)
    if (candidateGrams.size === 0) continue

    const shared: string[] = []
    for (const gram of candidateGrams) {
      if (currentGrams.has(gram)) shared.push(gram)
    }

    const shorter = Math.min(currentGrams.size, candidateGrams.size)
    const ratio = shorter === 0 ? 0 : shared.length / shorter

    if (shared.length < minShared || ratio < minRatio) continue
    matches.push({ ...candidate, sharedEntities: shared, ratio })
  }

  matches.sort(
    (a, b) =>
      b.sharedEntities.length - a.sharedEntities.length ||
      b.ratio - a.ratio ||
      b.score - a.score ||
      a.id.localeCompare(b.id),
  )

  return matches.slice(0, limit)
}
