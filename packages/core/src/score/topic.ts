import type { FilterDeclaration, RankingWeights, Signal, Topic } from '@hotlens/util'

import { CLICKBAIT_WORDS } from '../fingerprint/title'

export interface ScoreContext {
  readonly weights: RankingWeights

  readonly freshnessHalflifeHours: number
  readonly penalty: { readonly clickbait: number; readonly noSummary: number }

  readonly filters: readonly FilterDeclaration[]

  readonly sourceWeights: ReadonlyMap<string, number>

  readonly now: number

  readonly heatScale?: number
}

const SECONDS_PER_HOUR = 3600

export function countHits(title: string, term: string): number {
  if (term === '') return 0
  const haystack = title.toLowerCase()
  const needle = term.toLowerCase()
  if (haystack === '' || needle === '') return 0
  return haystack.includes(needle) ? 1 : 0
}

export function scoreTopic(topic: Topic, ctx: ScoreContext): Signal {
  const heatScale = ctx.heatScale ?? 1

  const heatNorm = topic.heat / (heatScale > 0 ? heatScale : 1)
  const heat = Math.log1p(heatNorm)

  const ageHours = Math.max(0, (ctx.now - topic.lastSeenAt) / SECONDS_PER_HOUR)
  const freshness = Math.pow(0.5, ageHours / ctx.freshnessHalflifeHours)

  let personal = 0
  const matched: string[] = []
  for (const filter of ctx.filters) {
    const hits = countHits(topic.canonicalTitle, filter.term)
    if (hits === 0) continue
    matched.push(filter.kind + ':' + filter.term)
    if (filter.kind === 'boost') personal += hits * filter.weight
    if (filter.kind === 'mute') personal -= hits * filter.weight
  }

  const sourceWeight =
    topic.members.length === 0
      ? 1
      : topic.members.reduce(
          (sum, member) => sum + (ctx.sourceWeights.get(member.item.sourceId) ?? 1),
          0,
        ) / topic.members.length
  const clickbaitHits = CLICKBAIT_WORDS.filter((word) => topic.canonicalTitle.includes(word)).length
  const hasSummary = topic.members.some((member) => (member.item.summary ?? '') !== '')
  const penalty =
    clickbaitHits * ctx.penalty.clickbait + (hasSummary ? 0 : ctx.penalty.noSummary)

  const breakdown = {
    heatNorm,
    heat,
    freshness,
    personal,
    sourceWeight,
    penalty,
  }

  const score =
    ctx.weights.heat * breakdown.heat +
    ctx.weights.freshness * breakdown.freshness +
    ctx.weights.personal * breakdown.personal +
    ctx.weights.source_weight * breakdown.sourceWeight -
    breakdown.penalty

  return { topic, score, breakdown, matchedFilters: matched }
}

export function isTopicMuted(
  topic: Topic,
  filters: readonly FilterDeclaration[],
  sourceCategories: ReadonlyMap<string, string> = new Map(),
): boolean {
  if (filters.length === 0) return false

  const sourceIds = new Set(topic.members.map((member) => member.item.sourceId))
  const categories = new Set(
    topic.members
      .map((member) => sourceCategories.get(member.item.sourceId))
      .filter((category): category is string => category !== undefined),
  )

  for (const filter of filters) {
    if (filter.kind === 'source_off' && sourceIds.has(filter.term)) return true
    if (filter.kind === 'category_off' && categories.has(filter.term)) return true
  }
  return false
}

export function scoreTopics(
  topics: readonly Topic[],
  ctx: ScoreContext,
): Signal[] {
  return topics.map((topic) => scoreTopic(topic, ctx)).sort((a, b) => b.score - a.score)
}
