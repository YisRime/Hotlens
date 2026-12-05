import { buildTopic, clusterItems, fingerprintOf, isTopicMuted, normalizeHeat, scoreTopics } from '@hotlens/core'
import type { FilterDeclaration, Item, RankingConfig, Topic } from '@hotlens/util'

import {
  itemId,
  listEnabledFilters,
  listSources,
  recordTopicMetric,
  fadeStaleTopics,
  replaceTopicItems,
  setItemTopicId,
  setTopicScore,
  setTopicBreakdown,
  upsertItems,
  upsertTopics,
  type HotlensDatabase,
} from '@hotlens/database'

export interface PersistRoundResult {
  readonly itemsTotal: number
  readonly itemsInserted: number
  readonly itemsUpdated: number
  readonly topicsWritten: number

  readonly topicsMuted: number

  readonly topicsFaded: number
}

export interface PersistRoundOptions {

  readonly ranking?: RankingConfig

  readonly now?: number
}

export function persistRound(
  database: HotlensDatabase,
  items: readonly Item[],
  options: PersistRoundOptions = {},
): PersistRoundResult {
  const now = options.now ?? Math.floor(Date.now() / 1000)

  const allSources = listSources(database)
  const sourceWeights = new Map(allSources.map((source) => [source.id, source.weight]))
  const sourceCategories = new Map(allSources.map((source) => [source.id, source.category]))

  const normalized = normalizeHeat(items)
  const stored = normalized.map((item) => ({ ...item, fingerprint: fingerprintOf(item.title) }))
  const written = upsertItems(database, stored)

  const dedupe = options.ranking?.dedupe
  const clusters = clusterItems(
    normalized,
    dedupe === undefined
      ? {}
      : {
          similarityThreshold: dedupe.similarity_threshold,
          editDistanceThreshold: dedupe.edit_distance_threshold,
          containmentThreshold: dedupe.containment_threshold,
          minSharedEntities: dedupe.min_shared_entities,
        },
  )
  const built: Topic[] = []
  for (const cluster of clusters) {
    const topic = buildTopic(cluster, sourceWeights)
    if (topic.ok) {
      built.push(topic.data)
    }
  }

  const filters: FilterDeclaration[] = [
    ...(options.ranking?.filters ?? []),
    ...listEnabledFilters(database),
  ]

  const kept = built.filter((topic) => !isTopicMuted(topic, filters, sourceCategories))
  const muted = built.length - kept.length

  const heatScale = kept.reduce((max, topic) => Math.max(max, topic.heat), 0)
  const scored =
    options.ranking === undefined
      ? kept.map((topic) => ({ topic, score: 0 }))
      : scoreTopics(kept, {
          weights: options.ranking.ranking.weights,
          freshnessHalflifeHours: options.ranking.ranking.freshness_halflife_hours,

          penalty: {
            clickbait: options.ranking.ranking.penalty.clickbait,
            noSummary: options.ranking.ranking.penalty.no_summary,
          },
          filters,
          sourceWeights,
          now,
          heatScale,
        })

  upsertTopics(database, scored.map((signal) => signal.topic))
  for (const signal of scored) {

    recordTopicMetric(database, {
      topicId: signal.topic.id,
      at: now,
      heat: signal.topic.heat,
      platforms: signal.topic.platformCount,
    })
    setTopicScore(database, signal.topic.id, signal.score)

    if ('breakdown' in signal && 'matchedFilters' in signal) {
      setTopicBreakdown(
        database,
        signal.topic.id,
        JSON.stringify({
          breakdown: signal.breakdown,
          matchedFilters: signal.matchedFilters,

          weights: options.ranking?.ranking.weights ?? null,
        }),
      )
    }
    const memberIds = signal.topic.members.map((member) =>
      itemId(member.item.sourceId, member.item.externalId),
    )
    replaceTopicItems(database, signal.topic.id, memberIds)
    for (const memberId of memberIds) {
      setItemTopicId(database, memberId, signal.topic.id)
    }
  }

  const topicsFaded = fadeStaleTopics(database, {
    now,
    afterHours: options.ranking?.ranking.fade_after_hours ?? 72,
  })

  return {
    itemsTotal: written.total,
    itemsInserted: written.inserted,
    itemsUpdated: written.updated,
    topicsWritten: scored.length,
    topicsMuted: muted,
    topicsFaded,
  }
}
