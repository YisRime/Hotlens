import type { HotlensDatabase } from './client'

const DAY_SECONDS = 24 * 60 * 60

export interface PruneOptions {

  readonly now?: number

  readonly runRetentionDays?: number

  readonly itemRetentionDays?: number

  readonly maxItems?: number

  readonly fadedTopicRetentionDays?: number

  readonly topicMetricsPerDay?: number

  readonly batchSize?: number
}

export interface PruneResult {
  readonly runs: number
  readonly items: number
  readonly fadedTopics: number
  readonly orphanTopics: number
  readonly topicMetrics: number
}

export const DEFAULT_PRUNE_OPTIONS: Required<PruneOptions> = {
  now: 0,
  runRetentionDays: 90,
  itemRetentionDays: 180,
  maxItems: 5000,
  fadedTopicRetentionDays: 30,
  topicMetricsPerDay: 288,
  batchSize: 500,
}

export function pruneDatabase(
  database: HotlensDatabase,
  options: PruneOptions = {},
): PruneResult {
  const now = options.now ?? Math.floor(Date.now() / 1000)
  const runCutoff = now - (options.runRetentionDays ?? DEFAULT_PRUNE_OPTIONS.runRetentionDays) * DAY_SECONDS
  const itemCutoff =
    now - (options.itemRetentionDays ?? DEFAULT_PRUNE_OPTIONS.itemRetentionDays) * DAY_SECONDS
  const maxItems = Math.max(0, options.maxItems ?? DEFAULT_PRUNE_OPTIONS.maxItems)
  const fadedCutoff =
    now -
    (options.fadedTopicRetentionDays ?? DEFAULT_PRUNE_OPTIONS.fadedTopicRetentionDays) * DAY_SECONDS
  const perDay = Math.max(
    1,
    options.topicMetricsPerDay ?? DEFAULT_PRUNE_OPTIONS.topicMetricsPerDay,
  )

  const sqlite = database.sqlite
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_PRUNE_OPTIONS.batchSize)

  const deleteInBatches = (sql: string, parameters: readonly unknown[]): number => {
    let deleted = 0
    for (;;) {
      const changes = sqlite.prepare(sql).run(...parameters, batchSize).changes
      deleted += changes
      if (changes < batchSize) return deleted
    }
  }

  const runs = deleteInBatches(
    'DELETE FROM runs WHERE rowid IN (SELECT rowid FROM runs WHERE started_at < ? LIMIT ?)',
    [runCutoff],
  )

  const overrides = new Map<string, number>()
  const configRows = sqlite
    .prepare("SELECT id, config FROM sources WHERE config IS NOT NULL")
    .all() as { id: string; config: string }[]
  for (const row of configRows) {
    try {
      const parsed = JSON.parse(row.config) as { retention?: { item_days?: unknown } }
      const days = parsed.retention?.item_days
      if (typeof days === 'number' && Number.isInteger(days) && days > 0) {
        overrides.set(row.id, days)
      }
    } catch {
      continue
    }
  }
  let items = 0
  for (const [sourceId, days] of overrides) {
    items += deleteInBatches(
      'DELETE FROM items WHERE id IN (SELECT id FROM items WHERE source_id = ? AND fetched_at < ? LIMIT ?)',
      [sourceId, now - days * DAY_SECONDS],
    )
  }

  items += deleteInBatches(
    `DELETE FROM items WHERE id IN (
       SELECT id FROM items WHERE fetched_at < ?
         AND source_id NOT IN (
           SELECT id FROM sources
           WHERE json_valid(config)
             AND CAST(json_extract(config, '$.retention.item_days') AS INTEGER) > 0
         )
       LIMIT ?
     )`,
    [itemCutoff],
  )

  let overflow = 0
  for (;;) {
    const changes = sqlite
      .prepare(
        `DELETE FROM items WHERE id IN (
           SELECT id FROM items ORDER BY fetched_at DESC LIMIT ? OFFSET ?
         )`,
      )
      .run(batchSize, maxItems).changes
    overflow += changes
    if (changes < batchSize) break
  }
  items += overflow

  const orphanTopics = deleteInBatches(
    'DELETE FROM topics WHERE id IN (SELECT id FROM topics WHERE id NOT IN (SELECT DISTINCT topic_id FROM topic_items) LIMIT ?)',
    [],
  )

  const fadedTopics = deleteInBatches(
    "DELETE FROM topics WHERE id IN (SELECT id FROM topics WHERE status = 'faded' AND last_seen_at < ? LIMIT ?)",
    [fadedCutoff],
  )

  const topicMetrics = deleteInBatches(
    `DELETE FROM topic_metrics WHERE id IN (
       SELECT id FROM (
         SELECT id,
                ROW_NUMBER() OVER (
                  PARTITION BY topic_id, date(at, 'unixepoch')
                  ORDER BY at DESC
                ) AS rn
         FROM topic_metrics
       ) WHERE rn > ? LIMIT ?
     )`,
    [perDay],
  )

  return { runs, items, fadedTopics, orphanTopics, topicMetrics }
}

export function previewPrune(
  database: HotlensDatabase,
  options: PruneOptions = {},
): PruneResult {
  const sqlite = database.sqlite
  sqlite.exec('BEGIN')
  try {
    const result = pruneDatabase(database, options)
    return result
  } finally {
    sqlite.exec('ROLLBACK')
  }
}

export function optimizeFtsIndex(database: HotlensDatabase): void {
  database.sqlite.prepare("INSERT INTO items_fts(items_fts) VALUES('optimize')").run()
}

export function rebuildFtsIndex(database: HotlensDatabase): void {
  database.sqlite.prepare("INSERT INTO items_fts(items_fts) VALUES('rebuild')").run()
}
