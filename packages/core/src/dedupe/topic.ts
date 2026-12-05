import {
  TopicSchema,
  err,
  ok,
  type Item,
  type Result,
  type Topic,
  type TopicMember,
} from '@hotlens/util'

import { fnv1a64Hex } from '../fingerprint/simhash'

import { type Cluster, effectiveTime } from './cluster'

export const TOPIC_ID_PREFIX = 't_'

export const TOPIC_ID_HASH_LENGTH = 12

export const MIN_CANONICAL_TITLE_LENGTH = 10

export const DEFAULT_SOURCE_WEIGHT = 1

export type SourceWeights = ReadonlyMap<string, number>

export type BuildTopicErrorCode = 'empty_cluster' | 'invalid_topic'

function weightOf(sourceId: string, weights: SourceWeights): number {
  return weights.get(sourceId) ?? DEFAULT_SOURCE_WEIGHT
}

function compareForCanonical(a: Item, b: Item, weights: SourceWeights): number {
  const weightDiff = weightOf(b.sourceId, weights) - weightOf(a.sourceId, weights)
  if (weightDiff !== 0) return weightDiff

  const aLong = a.title.length >= MIN_CANONICAL_TITLE_LENGTH
  const bLong = b.title.length >= MIN_CANONICAL_TITLE_LENGTH
  if (aLong !== bLong) return aLong ? -1 : 1
  if (aLong && bLong) {
    const lengthDiff = b.title.length - a.title.length
    if (lengthDiff !== 0) return lengthDiff
  }

  return effectiveTime(a) - effectiveTime(b)
}

function selectCanonical(items: readonly Item[], weights: SourceWeights): Item | undefined {
  let best: Item | undefined
  for (const item of items) {
    if (best === undefined || compareForCanonical(item, best, weights) < 0) {
      best = item
    }
  }
  return best
}

function topicIdOf(canonicalUrl: string): string {
  return TOPIC_ID_PREFIX + fnv1a64Hex(canonicalUrl).slice(0, TOPIC_ID_HASH_LENGTH)
}

export function buildTopic(
  cluster: Cluster,
  weights: SourceWeights,
): Result<Topic, BuildTopicErrorCode> {
  const items = [...cluster.items].sort((a, b) => effectiveTime(a) - effectiveTime(b))
  const canonical = selectCanonical(items, weights)
  if (canonical === undefined) {
    return err('empty_cluster', '簇内没有条目，无法组装 Topic')
  }

  const members: TopicMember[] = items.map((item) => ({ item, isCanonical: item === canonical }))
  const first = items[0]
  const last = items[items.length - 1]
  if (first === undefined || last === undefined) {
    return err('empty_cluster', '簇内没有条目，无法组装 Topic')
  }

  const hasNormalizedHeat = items.some((item) => item.metrics?.heatNorm !== undefined)
  const heat = hasNormalizedHeat
    ? items.reduce((sum, item) => sum + (item.metrics?.heatNorm ?? 0), 0)
    : items.reduce((sum, item) => sum + (item.metrics?.heat ?? 0), 0)

  const candidate = {
    id: topicIdOf(canonical.url),
    canonicalTitle: canonical.title,
    canonicalUrl: canonical.url,
    firstSeenAt: effectiveTime(first),
    lastSeenAt: effectiveTime(last),
    heat,
    platformCount: new Set(items.map((item) => item.sourceId)).size,

    score: 0,
    status: 'active' as const,
    members,
  }

  const parsed = TopicSchema.safeParse(candidate)
  if (!parsed.success) {
    return err(
      'invalid_topic',
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
    )
  }

  return ok(parsed.data)
}
