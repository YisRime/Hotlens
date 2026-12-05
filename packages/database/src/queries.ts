import { createHash } from 'node:crypto'

import { desc, eq } from 'drizzle-orm'

import { parseAttachments, parseScoreBreakdown, parseStringArray } from '@hotlens/util'
import type { FilterDeclaration, StoredItem, StoredScoreBreakdown, Topic } from '@hotlens/util'

import type { HotlensDatabase } from './client'
import type { NewSource } from './schema'
import {
  digests,
  filters,
  runs,
  runSources,
  sources,
  topics,
  type NewRun,
  type NewRunSource,
} from './schema'

export function listEnabledSources(database: HotlensDatabase) {
  return database.db.select().from(sources).where(eq(sources.enabled, true)).all()
}

export function getSourceById(database: HotlensDatabase, id: string) {
  return database.db.select().from(sources).where(eq(sources.id, id)).get()
}

export function lastSuccessAtBySource(database: HotlensDatabase): Map<string, number> {
  const rows = database.sqlite
    .prepare("SELECT source_id, MAX(fetched_at) AS at FROM run_sources WHERE status = 'ok' GROUP BY source_id")
    .all() as { source_id: string; at: number }[]

  return new Map(rows.map((row) => [row.source_id, row.at]))
}

export function startRun(database: HotlensDatabase, trigger: string, startedAt: number): number {
  const inserted = database.db
    .insert(runs)
    .values({ trigger, startedAt, status: 'running' } satisfies NewRun)
    .returning({ id: runs.id })
    .all()

  const runId = inserted[0]?.id
  if (runId === undefined) {
    throw new Error('无法创建 runs 记录')
  }
  return runId
}

export function recordRunSource(
  database: HotlensDatabase,
  record: Omit<NewRunSource, 'id'>,
): void {
  database.db.insert(runSources).values(record).run()
}

export function finishRun(
  database: HotlensDatabase,
  runId: number,
  values: { finishedAt: number; status: string; itemCount: number; topicCount?: number },
): void {
  database.db.update(runs).set(values).where(eq(runs.id, runId)).run()
}

export interface TopicMetricPoint {
  readonly at: number
  readonly heat: number
  readonly platforms: number
}

export function recordTopicMetric(
  database: HotlensDatabase,
  point: TopicMetricPoint & { topicId: string },
): void {
  database.sqlite
    .prepare('INSERT INTO topic_metrics (topic_id, at, heat, platforms) VALUES (?, ?, ?, ?)')
    .run(point.topicId, point.at, point.heat, point.platforms)
}

export function listTopicMetrics(
  database: HotlensDatabase,
  topicId: string,
  limit = 288,
): TopicMetricPoint[] {
  const rows = database.sqlite
    .prepare(
      `SELECT at, heat, platforms FROM topic_metrics
       WHERE topic_id = ? ORDER BY at DESC LIMIT ?`,
    )
    .all(topicId, Math.max(1, limit)) as TopicMetricPoint[]

  return rows.reverse()
}

export function countTopicsSince(database: HotlensDatabase, since: number): number {
  const row = database.sqlite
    .prepare('SELECT COUNT(*) AS count FROM topics WHERE first_seen_at >= ?')
    .get(Math.floor(since)) as { count: number }
  return row.count
}

export type ScoreBreakdownRow = StoredScoreBreakdown

export function getTopicBreakdowns(
  database: HotlensDatabase,
  ids: readonly string[],
): Map<string, ScoreBreakdownRow | null> {
  const result = new Map<string, ScoreBreakdownRow | null>()
  if (ids.length === 0) return result
  const placeholders = ids.map(() => '?').join(', ')
  const rows = database.sqlite
    .prepare(`SELECT id, score_breakdown FROM topics WHERE id IN (${placeholders})`)
    .all(...ids) as { id: string; score_breakdown: string | null }[]

  for (const row of rows) {
    result.set(row.id, parseScoreBreakdown(row.score_breakdown))
  }
  return result
}

export function listTopicFirstSeen(
  database: HotlensDatabase,
  ids: readonly string[],
): { id: string; firstSeenAt: number }[] {
  if (ids.length === 0) return []
  const placeholders = ids.map(() => '?').join(', ')
  const rows = database.sqlite
    .prepare(`SELECT id, first_seen_at FROM topics WHERE id IN (${placeholders})`)
    .all(...ids) as { id: string; first_seen_at: number }[]
  return rows.map((row) => ({ id: row.id, firstSeenAt: row.first_seen_at }))
}

export function countNewTopicsByDigest(
  database: HotlensDatabase,
  digests: readonly { readonly id: number; readonly startedAt: number; readonly topicIds: string }[],
): Map<number, number> {
  const idsByDigest = new Map<number, string[]>()
  const allIds = new Set<string>()
  for (const digest of digests) {
    const ids = parseStringArray(digest.topicIds)
    idsByDigest.set(digest.id, ids)
    for (const id of ids) allIds.add(id)
  }

  const firstSeen = new Map<string, number>()
  for (const row of listTopicFirstSeen(database, [...allIds])) {
    firstSeen.set(row.id, row.firstSeenAt)
  }

  const counts = new Map<number, number>()
  for (const digest of digests) {
    const ids = idsByDigest.get(digest.id) ?? []
    let fresh = 0
    for (const id of ids) {
      const at = firstSeen.get(id)
      if (at !== undefined && at >= digest.startedAt) fresh += 1
    }
    counts.set(digest.id, fresh)
  }
  return counts
}

export interface DigestRef {
  readonly id: number
  readonly window: string
  readonly startedAt: number
  readonly endedAt: number
}

export function listDigestsForTopic(
  database: HotlensDatabase,
  topicId: string,
  limit = 5,
): DigestRef[] {
  const rows = database.sqlite
    .prepare(
      `SELECT d.id, d.window, d.started_at, d.ended_at
         FROM digests d
        WHERE json_valid(d.topic_ids)
          AND EXISTS (SELECT 1 FROM json_each(d.topic_ids) j WHERE j.value = ?)
        ORDER BY d.started_at DESC
        LIMIT ?`,
    )
    .all(topicId, Math.max(1, limit)) as {
    id: number
    window: string
    started_at: number
    ended_at: number
  }[]

  return rows.map((row) => ({
    id: row.id,
    window: row.window,
    startedAt: row.started_at,
    endedAt: row.ended_at,
  }))
}

export interface SourceRunHistory {
  readonly sourceId: string
  readonly status: string
  readonly itemCount: number
  readonly fetchedAt: number
  readonly ms: number | null
  readonly message: string | null

  readonly errorCode: string | null
}

export function listSourceRunHistory(
  database: HotlensDatabase,
  perSourceLimit = 10,
): Map<string, SourceRunHistory[]> {
  const rows = database.sqlite
    .prepare(
      `SELECT source_id, status, item_count, fetched_at, ms, message, error_code
       FROM run_sources ORDER BY fetched_at DESC`,
    )
    .all() as {
    source_id: string
    status: string
    item_count: number
    fetched_at: number
    ms: number | null
    message: string | null
    error_code: string | null
  }[]

  const bySource = new Map<string, SourceRunHistory[]>()
  for (const row of rows) {
    const list = bySource.get(row.source_id)
    if (list === undefined) {
      bySource.set(row.source_id, [
        {
          sourceId: row.source_id,
          status: row.status,
          itemCount: row.item_count,
          fetchedAt: row.fetched_at,
          ms: row.ms,
          message: row.message,
          errorCode: row.error_code,
        },
      ])
      continue
    }
    if (list.length < Math.max(1, perSourceLimit)) {
      list.push({
        sourceId: row.source_id,
        status: row.status,
        itemCount: row.item_count,
        fetchedAt: row.fetched_at,
        ms: row.ms,
        message: row.message,
        errorCode: row.error_code,
      })
    }
  }
  return bySource
}

export interface SourceStats {
  readonly sourceId: string
  readonly name: string
  readonly kind: string
  readonly category: string
  readonly weight: number
  readonly intervalMin: number
  readonly enabled: boolean

  readonly itemCount: number

  readonly okRuns: number
  readonly totalRuns: number

  readonly lastOkAt: number | null

  readonly lastOkItemCount: number | null

  readonly avgMs: number | null
}

export function listSourceStats(database: HotlensDatabase): SourceStats[] {
  const rows = database.sqlite
    .prepare(
      `SELECT
         s.id            AS source_id,
         s.name          AS name,
         s.kind          AS kind,
         s.category      AS category,
         s.weight        AS weight,
         s.interval_min  AS interval_min,
         s.enabled       AS enabled,
         (SELECT COUNT(*) FROM items i WHERE i.source_id = s.id) AS item_count,
         (SELECT COUNT(*) FROM run_sources r WHERE r.source_id = s.id AND r.status = 'ok')  AS ok_runs,
         (SELECT COUNT(*) FROM run_sources r WHERE r.source_id = s.id)                      AS total_runs,
         (SELECT MAX(r.fetched_at) FROM run_sources r WHERE r.source_id = s.id AND r.status = 'ok') AS last_ok_at,
         (SELECT r.item_count FROM run_sources r
            WHERE r.source_id = s.id AND r.status = 'ok'
            ORDER BY r.fetched_at DESC LIMIT 1) AS last_ok_item_count,
         (SELECT AVG(r.ms) FROM (
            SELECT ms FROM run_sources
            WHERE source_id = s.id AND status = 'ok' AND ms IS NOT NULL
            ORDER BY fetched_at DESC LIMIT 10
          ) r) AS avg_ms
       FROM sources s
       ORDER BY s.id`,
    )
    .all() as {
    source_id: string
    name: string
    kind: string
    category: string
    weight: number
    interval_min: number
    enabled: number
    item_count: number
    ok_runs: number
    total_runs: number
    last_ok_at: number | null
    last_ok_item_count: number | null
    avg_ms: number | null
  }[]

  return rows.map((row) => ({
    sourceId: row.source_id,
    name: row.name,
    kind: row.kind,
    category: row.category,
    weight: row.weight,
    intervalMin: row.interval_min,
    enabled: row.enabled === 1,
    itemCount: row.item_count,
    okRuns: row.ok_runs,
    totalRuns: row.total_runs,
    lastOkAt: row.last_ok_at,
    lastOkItemCount: row.last_ok_item_count,
    avgMs: row.avg_ms === null ? null : Math.round(row.avg_ms),
  }))
}

export function setSourceEnabled(
  database: HotlensDatabase,
  sourceId: string,
  enabled: boolean,
): boolean {
  const existing = database.sqlite
    .prepare('SELECT id FROM sources WHERE id = ?')
    .get(sourceId) as { id: string } | undefined
  if (existing === undefined) return false

  database.sqlite.prepare('UPDATE sources SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, sourceId)
  return true
}

export interface FilterRow {
  readonly id: number
  readonly kind: string
  readonly term: string
  readonly weight: number
  readonly enabled: boolean
  readonly createdAt: number
}

export function listFilters(database: HotlensDatabase): FilterRow[] {
  return database.db
    .select()
    .from(filters)
    .orderBy(filters.id)
    .all()
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      term: row.term,
      weight: row.weight,
      enabled: row.enabled,
      createdAt: row.createdAt,
    }))
}

export function addFilter(
  database: HotlensDatabase,
  filter: { kind: string; term: string; weight: number },
): number {
  const existing = database.sqlite
    .prepare('SELECT id FROM filters WHERE kind = ? AND term = ?')
    .get(filter.kind, filter.term) as { id: number } | undefined

  if (existing !== undefined) {
    database.db
      .update(filters)
      .set({ weight: filter.weight, enabled: true })
      .where(eq(filters.id, existing.id))
      .run()
    return existing.id
  }

  const inserted = database.db
    .insert(filters)
    .values({ kind: filter.kind, term: filter.term, weight: filter.weight })
    .returning({ id: filters.id })
    .all()

  const id = inserted[0]?.id
  if (id === undefined) {
    throw new Error('无法创建 filters 记录')
  }
  return id
}

export function removeFilter(database: HotlensDatabase, id: number): boolean {
  const existing = database.db.select().from(filters).where(eq(filters.id, id)).get()
  if (existing === undefined) return false

  database.db.delete(filters).where(eq(filters.id, id)).run()
  return true
}

export function setFilterWeight(database: HotlensDatabase, id: number, weight: number): boolean {
  const existing = database.db.select().from(filters).where(eq(filters.id, id)).get()
  if (existing === undefined) return false

  database.db.update(filters).set({ weight }).where(eq(filters.id, id)).run()
  return true
}

export function setFilterEnabled(database: HotlensDatabase, id: number, enabled: boolean): boolean {
  const existing = database.db.select().from(filters).where(eq(filters.id, id)).get()
  if (existing === undefined) return false

  database.db.update(filters).set({ enabled }).where(eq(filters.id, id)).run()
  return true
}

export function listEnabledFilters(database: HotlensDatabase): FilterDeclaration[] {
  const rows = database.db.select().from(filters).where(eq(filters.enabled, true)).all()
  return rows.map((row) => ({
    kind: row.kind as FilterDeclaration['kind'],
    term: row.term,
    weight: row.weight,
  }))
}

export function setTopicBreakdown(database: HotlensDatabase, topicId: string, json: string): void {
  database.sqlite.prepare('UPDATE topics SET score_breakdown = ? WHERE id = ?').run(json, topicId)
}

export function setTopicScore(database: HotlensDatabase, topicId: string, score: number): void {
  database.db.update(topics).set({ score }).where(eq(topics.id, topicId)).run()
}

export function listSources(database: HotlensDatabase) {
  return database.db.select().from(sources).all()
}

export function insertSource(database: HotlensDatabase, source: NewSource): void {
  database.db.insert(sources).values(source).run()
}

export function itemId(sourceId: string, externalId: string): string {
  return createHash('sha1').update(sourceId + ':' + externalId, 'utf8').digest('hex')
}

export interface UpsertItemsResult {
  readonly total: number
  readonly inserted: number
  readonly updated: number
}

export function upsertItems(
  database: HotlensDatabase,
  items: readonly StoredItem[],
): UpsertItemsResult {
  const exists = database.sqlite.prepare(
    'SELECT fetched_at FROM items WHERE source_id = ? AND external_id = ?',
  )
  const write = database.sqlite.prepare(
    `INSERT INTO items (id, source_id, external_id, title, url, url_raw, summary,
       published_at, fetched_at, metrics, tags, attachments, fingerprint, topic_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
     ON CONFLICT(source_id, external_id) DO UPDATE SET
       title = excluded.title,
       url = excluded.url,
       url_raw = excluded.url_raw,
       summary = excluded.summary,
       published_at = excluded.published_at,
       fetched_at = excluded.fetched_at,
       metrics = excluded.metrics,
       tags = excluded.tags,
       attachments = excluded.attachments,
       fingerprint = excluded.fingerprint`,
  )

  let inserted = 0
  let updated = 0

  const writeAll = database.sqlite.transaction((rows: readonly StoredItem[]) => {
    for (const item of rows) {
      const before = exists.get(item.sourceId, item.externalId) as { fetched_at: number } | undefined
      write.run(
        itemId(item.sourceId, item.externalId),
        item.sourceId,
        item.externalId,
        item.title,
        item.url,
        item.urlRaw,
        item.summary ?? null,
        item.publishedAt,
        item.fetchedAt,
        item.metrics === undefined ? null : JSON.stringify(item.metrics),
        item.tags === undefined || item.tags.length === 0 ? null : JSON.stringify(item.tags),
        item.attachments === undefined || item.attachments.length === 0
          ? null
          : JSON.stringify(item.attachments),
        item.fingerprint,
      )
      if (before === undefined) inserted += 1
      else updated += 1
    }
  })

  writeAll(items)
  return { total: items.length, inserted, updated }
}

export interface ItemSearchHit {
  readonly id: string
  readonly sourceId: string
  readonly title: string
  readonly url: string
  readonly summary: string | null
  readonly publishedAt: number | null
  readonly fetchedAt: number
  readonly rank: number

  readonly tags: readonly string[]
}

interface ItemSearchRow {
  readonly id: string
  readonly source_id: string
  readonly title: string
  readonly url: string
  readonly summary: string | null
  readonly published_at: number | null
  readonly fetched_at: number
  readonly rank: number
  readonly tags: string | null
}

function toSearchHit(row: ItemSearchRow): ItemSearchHit {
  return {
    id: row.id,
    sourceId: row.source_id,
    title: row.title,
    url: row.url,
    summary: row.summary,
    publishedAt: row.published_at,
    fetchedAt: row.fetched_at,
    rank: row.rank,
    tags: parseStringArray(row.tags),
  }
}

function escapeLike(text: string): string {
  return text.replace(/([%_\\])/g, '\\$1')
}

interface SearchFilterOptions {
  readonly sourceId?: string
  readonly tag?: string
  readonly category?: string

  readonly fetchedSince?: number
}

function buildSearchFilterClause(
  options: SearchFilterOptions,
  params: string[],
): string {
  const extra: string[] = []
  if (options.sourceId !== undefined) {
    extra.push('i.source_id = ?')
    params.push(options.sourceId)
  }
  if (options.tag !== undefined) {

    extra.push("i.tags LIKE ?")
    params.push('%"' + options.tag + '"%')
  }
  if (options.category !== undefined) {

    extra.push('i.source_id IN (SELECT id FROM sources WHERE category = ?)')
    params.push(options.category)
  }
  if (options.fetchedSince !== undefined) {
    extra.push('i.fetched_at >= ?')
    params.push(String(options.fetchedSince))
  }
  return extra.length === 0 ? '' : ' AND ' + extra.join(' AND ')
}

export const BROAD_QUERY_MATCH_THRESHOLD = 5000

export function searchItems(
  database: HotlensDatabase,
  query: string,
  limit = 50,
  options: { sourceId?: string; tag?: string; category?: string; offset?: number } = {},
): ItemSearchHit[] {
  const trimmed = query.trim()
  if (trimmed === '') return []

  const columns = 'id, source_id, title, url, summary, published_at, fetched_at, tags'

  const extraParams: string[] = []
  const extraSql = buildSearchFilterClause(options, extraParams)

  if (trimmed.length < 3) {
    const rows = database.sqlite
      .prepare(
        'SELECT ' + columns + ', 0 AS rank FROM items i ' +
          "WHERE i.title LIKE ? ESCAPE '\\'" + extraSql +
          ' ORDER BY i.fetched_at DESC LIMIT ? OFFSET ?',
      )
      .all('%' + escapeLike(trimmed) + '%', ...extraParams, limit, Math.max(0, options.offset ?? 0)) as ItemSearchRow[]
    return rows.map(toSearchHit)
  }

  const phrase = '"' + trimmed.replace(/"/g, '""') + '"'

  const matchCount = database.sqlite
    .prepare(
      'SELECT COUNT(*) AS c FROM items_fts f JOIN items i ON i.rowid = f.rowid ' +
        'WHERE items_fts MATCH ?' + extraSql,
    )
    .get(phrase, ...extraParams) as { c: number }
  const broad = matchCount.c > BROAD_QUERY_MATCH_THRESHOLD
  const sql = broad
    ? 'SELECT i.id, i.source_id, i.title, i.url, i.summary, i.published_at, i.fetched_at, i.tags, ' +
      '0 AS rank FROM items_fts f JOIN items i ON i.rowid = f.rowid ' +
      'WHERE items_fts MATCH ?' + extraSql + ' ORDER BY i.fetched_at DESC, i.id DESC LIMIT ? OFFSET ?'
    : 'SELECT i.id, i.source_id, i.title, i.url, i.summary, i.published_at, i.fetched_at, i.tags, ' +
      'f.rank AS rank FROM items_fts f JOIN items i ON i.rowid = f.rowid ' +
      'WHERE items_fts MATCH ?' + extraSql + ' ORDER BY rank LIMIT ? OFFSET ?'
  const rows = database.sqlite
    .prepare(sql)
    .all(phrase, ...extraParams, limit, Math.max(0, options.offset ?? 0)) as ItemSearchRow[]
  return rows.map(toSearchHit)
}

export function countSearchItems(
  database: HotlensDatabase,
  query: string,
  options: {
    sourceId?: string
    tag?: string
    category?: string

    fetchedSince?: number
  } = {},
): number {
  const trimmed = query.trim()
  if (trimmed === '') return 0

  const extraParams: string[] = []
  const extraSql = buildSearchFilterClause(options, extraParams)

  if (trimmed.length < 3) {
    const row = database.sqlite
      .prepare(
        'SELECT COUNT(*) AS c FROM items i ' +
          "WHERE i.title LIKE ? ESCAPE '\\'" + extraSql,
      )
      .get('%' + escapeLike(trimmed) + '%', ...extraParams) as { c: number }
    return row.c
  }

  const phrase = '"' + trimmed.replace(/"/g, '""') + '"'
  const row = database.sqlite
    .prepare(
      'SELECT COUNT(*) AS c ' +
      'FROM items_fts f JOIN items i ON i.rowid = f.rowid ' +
      'WHERE items_fts MATCH ?' + extraSql,
    )
    .get(phrase, ...extraParams) as { c: number }
  return row.c
}

export function upsertTopics(database: HotlensDatabase, topics: readonly Topic[]): void {
  if (topics.length === 0) return

  const write = database.sqlite.prepare(
    `INSERT INTO topics (id, canonical_title, canonical_url, first_seen_at, last_seen_at,
       heat, platform_count, score, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       canonical_title = excluded.canonical_title,
       canonical_url = excluded.canonical_url,
       first_seen_at = MIN(topics.first_seen_at, excluded.first_seen_at),
       last_seen_at = MAX(topics.last_seen_at, excluded.last_seen_at),
       heat = excluded.heat,
       platform_count = excluded.platform_count,
       score = excluded.score,
       status = excluded.status`,
  )

  const writeAll = database.sqlite.transaction((rows: readonly Topic[]) => {
    for (const topic of rows) {
      write.run(
        topic.id,
        topic.canonicalTitle,
        topic.canonicalUrl,
        topic.firstSeenAt,
        topic.lastSeenAt,
        topic.heat,
        topic.platformCount,
        topic.score,
        topic.status,
      )
    }
  })

  writeAll(topics)
}

export function replaceTopicItems(
  database: HotlensDatabase,
  topicId: string,
  itemIds: readonly string[],
): void {
  const remove = database.sqlite.prepare('DELETE FROM topic_items WHERE topic_id = ?')
  const add = database.sqlite.prepare(
    'INSERT OR IGNORE INTO topic_items (topic_id, item_id) VALUES (?, ?)',
  )

  const apply = database.sqlite.transaction((rows: readonly string[]) => {
    remove.run(topicId)
    for (const id of rows) {
      add.run(topicId, id)
    }
  })

  apply(itemIds)
}

export function setItemTopicId(
  database: HotlensDatabase,
  id: string,
  topicId: string,
): void {
  database.sqlite.prepare('UPDATE items SET topic_id = ? WHERE id = ?').run(topicId, id)
}

export interface TopicItemRow {
  readonly id: string
  readonly sourceId: string
  readonly title: string
  readonly url: string
  readonly summary: string | null
  readonly publishedAt: number | null
  readonly fetchedAt: number

  readonly metrics: { heat?: number; rank?: number; comments?: number; heatNorm?: number } | null

  readonly tags: readonly string[]

  readonly attachments: readonly { url: string; type?: string; size?: number }[]
}

function parseTags(raw: string | null): readonly string[] {
  return parseStringArray(raw)
}

export function listTagCounts(database: HotlensDatabase): { tag: string; count: number }[] {
  const rows = database.sqlite
    .prepare(

      `WITH valid AS (
         SELECT id, tags FROM items
          WHERE tags IS NOT NULL AND json_valid(tags) AND json_type(tags) = 'array'
       )
       SELECT tag, COUNT(*) AS count FROM (
         SELECT DISTINCT valid.id AS item_id, j.value AS tag
           FROM valid, json_each(valid.tags) j
       )
       GROUP BY tag`,
    )
    .all() as { tag: string; count: number }[]

  return rows.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export interface CollectionTopicRow {
  readonly id: string
  readonly title: string
  readonly score: number
  readonly lastSeenAt: number
  readonly tags: readonly string[]
}

export function listCollectionTopics(database: HotlensDatabase, limit = 2000): CollectionTopicRow[] {
  const rows = database.sqlite
    .prepare(
      `SELECT t.id, t.canonical_title AS title, t.score, t.last_seen_at AS lastSeenAt,
         COALESCE((
           SELECT json_group_array(DISTINCT j.value)
             FROM topic_items ti
             JOIN items i ON i.id = ti.item_id
             CROSS JOIN json_each(CASE WHEN i.tags IS NOT NULL AND json_valid(i.tags) AND json_type(i.tags) = 'array' THEN i.tags ELSE '[]' END) j
            WHERE ti.topic_id = t.id
         ), '[]') AS tags
       FROM topics t
       ORDER BY t.score DESC, t.last_seen_at DESC, t.id ASC
       LIMIT ?`,
    )
    .all(Math.max(1, Math.floor(limit))) as {
    id: string
    title: string
    score: number
    lastSeenAt: number
    tags: string
  }[]

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    score: row.score,
    lastSeenAt: row.lastSeenAt,
    tags: parseStringArray(row.tags),
  }))
}

function parseMetrics(raw: string | null): {
  heat?: number
  rank?: number
  comments?: number
  heatNorm?: number
} | null {
  if (raw === null || raw === '') return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const source = parsed as Record<string, unknown>
    const metrics: { heat?: number; rank?: number; comments?: number; heatNorm?: number } = {}
    if (typeof source.heat === 'number') metrics.heat = source.heat
    if (typeof source.rank === 'number') metrics.rank = source.rank
    if (typeof source.comments === 'number') metrics.comments = source.comments
    if (typeof source.heatNorm === 'number') metrics.heatNorm = source.heatNorm
    return Object.keys(metrics).length === 0 ? null : metrics
  } catch {
    return null
  }
}

export function getTopicWithItems(
  database: HotlensDatabase,
  topicId: string,
): { topic: typeof topics.$inferSelect; items: TopicItemRow[] } | undefined {
  const topic = database.db.select().from(topics).where(eq(topics.id, topicId)).get()
  if (topic === undefined) return undefined

  const rows = database.sqlite
    .prepare(
      `SELECT i.id, i.source_id, i.external_id, i.title, i.url, i.summary, i.published_at,
              i.fetched_at, i.metrics, i.tags, i.attachments, i.fingerprint
       FROM topic_items t JOIN items i ON i.id = t.item_id
       WHERE t.topic_id = ? ORDER BY i.published_at`,
    )
    .all(topicId) as {
    id: string
    source_id: string
    external_id: string
    title: string
    url: string
    summary: string | null
    published_at: number | null
    fetched_at: number
    metrics: string | null
    tags: string | null
    attachments: string | null
    fingerprint: string
  }[]

  return {
    topic,
    items: rows.map((row) => ({
      id: row.id,
      sourceId: row.source_id,
      title: row.title,
      url: row.url,
      summary: row.summary,
      publishedAt: row.published_at,
      fetchedAt: row.fetched_at,
      metrics: parseMetrics(row.metrics),
      tags: parseTags(row.tags),
      attachments: parseAttachments(row.attachments),
    })),
  }
}

export function saveDigest(
  database: HotlensDatabase,
  values: {
    window: string
    startedAt: number
    endedAt: number
    markdown: string
    topicIds: readonly string[]
    pushedTo?: string
  },
): number {
  const inserted = database.db
    .insert(digests)
    .values({
      window: values.window,
      startedAt: values.startedAt,
      endedAt: values.endedAt,
      markdown: values.markdown,
      topicIds: JSON.stringify(values.topicIds),
      pushedTo: values.pushedTo ?? null,
    })
    .returning({ id: digests.id })
    .all()

  const id = inserted[0]?.id
  if (id === undefined) {
    throw new Error('无法创建 digests 记录')
  }
  return id
}

export interface DailyStats {

  readonly day: string
  readonly runs: number
  readonly okRuns: number

  readonly items: number
  readonly topics: number
}

export function listDailyStats(database: HotlensDatabase, days = 14): DailyStats[] {
  const since = Math.floor(Date.now() / 1000) - Math.max(1, days) * 24 * 60 * 60

  const rows = database.sqlite
    .prepare(
      `SELECT date(started_at, 'unixepoch') AS day,
              COUNT(*) AS runs,
              SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS ok_runs,
              SUM(item_count) AS items,
              SUM(topic_count) AS topics
       FROM runs
       WHERE started_at >= ?
       GROUP BY day
       ORDER BY day DESC`,
    )
    .all(since) as {
    day: string
    runs: number
    ok_runs: number
    items: number
    topics: number
  }[]

  return rows.map((row) => ({
    day: row.day,
    runs: row.runs,
    okRuns: row.ok_runs,
    items: row.items,
    topics: row.topics,
  }))
}

export interface RunRecord {
  readonly id: number

  readonly trigger: string
  readonly startedAt: number
  readonly finishedAt: number | null
  readonly status: string
  readonly itemCount: number
  readonly topicCount: number
}

export function listRuns(database: HotlensDatabase, limit = 30): RunRecord[] {
  const rows = database.sqlite
    .prepare(
      `SELECT id, trigger, started_at, finished_at, status, item_count, topic_count
       FROM runs ORDER BY started_at DESC LIMIT ?`,
    )
    .all(limit) as {
    id: number
    trigger: string
    started_at: number
    finished_at: number | null
    status: string
    item_count: number
    topic_count: number
  }[]

  return rows.map((row) => ({
    id: row.id,
    trigger: row.trigger,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    status: row.status,
    itemCount: row.item_count,
    topicCount: row.topic_count,
  }))
}

export function findDigestIdForDay(database: HotlensDatabase, day: string): number | null {
  const row = database.sqlite
    .prepare(
      `SELECT id FROM digests
       WHERE date(ended_at, 'unixepoch') = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(day) as { id: number } | undefined
  return row === undefined ? null : row.id
}

export function listConsecutiveFailures(database: HotlensDatabase): Record<string, number> {
  const rows = database.sqlite
    .prepare('SELECT source_id, status FROM run_sources ORDER BY fetched_at DESC, id DESC')
    .all() as { source_id: string; status: string }[]

  const counts: Record<string, number> = {}
  const settled = new Set<string>()

  for (const row of rows) {
    if (settled.has(row.source_id)) continue
    if (row.status === 'ok' || row.status === 'skipped') {
      settled.add(row.source_id)
      continue
    }
    counts[row.source_id] = (counts[row.source_id] ?? 0) + 1
  }

  return counts
}

export interface LastAttempt {
  readonly at: number
  readonly status: 'ok' | 'empty' | 'blocked' | 'error' | 'skipped'
  readonly errorCode: string | null

  readonly message: string | null
}

export function listLastAttempts(database: HotlensDatabase): Map<string, LastAttempt> {
  const rows = database.sqlite
    .prepare(
      `SELECT r.source_id, r.fetched_at, r.status, r.error_code, r.message
       FROM run_sources r
       JOIN (SELECT MAX(id) AS id FROM run_sources GROUP BY source_id) AS latest ON latest.id = r.id`,
    )
    .all() as {
    source_id: string
    fetched_at: number
    status: LastAttempt['status']
    error_code: string | null
    message: string | null
  }[]

  return new Map(
    rows.map((row) => [
      row.source_id,
      {
        at: row.fetched_at,
        status: row.status,
        errorCode: row.error_code,
        message: row.message,
      },
    ]),
  )
}

export interface LibraryTotals {
  readonly runs: number

  readonly okRuns: number

  readonly partialRuns: number

  readonly failedRuns: number
  readonly items: number

  readonly topics: number
  readonly digests: number
  readonly sources: number
  readonly enabledSources: number

  readonly lastRunAt: number | null

  readonly lastDataAt: number | null

  readonly lastRunTrigger: string | null
}

export function getLibraryTotals(database: HotlensDatabase): LibraryTotals {
  const row = database.sqlite
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM runs) AS runs,
         (SELECT COUNT(*) FROM runs WHERE status = 'ok') AS ok_runs,
         (SELECT COUNT(*) FROM runs WHERE status = 'partial') AS partial_runs,
         (SELECT COUNT(*) FROM runs WHERE status = 'failed') AS failed_runs,
         (SELECT COUNT(*) FROM items) AS items,
         (SELECT COUNT(*) FROM topics WHERE status = 'active') AS topics,
         (SELECT COUNT(*) FROM digests) AS digests,
         (SELECT COUNT(*) FROM sources) AS sources,
         (SELECT COUNT(*) FROM sources WHERE enabled = 1) AS enabled_sources,
         (SELECT MAX(started_at) FROM runs) AS last_run_at,
         (SELECT MAX(started_at) FROM runs WHERE item_count > 0) AS last_data_at,
         (SELECT trigger FROM runs ORDER BY started_at DESC LIMIT 1) AS last_run_trigger`,
    )
    .get() as {
    runs: number
    ok_runs: number
    items: number
    topics: number
    digests: number
    sources: number
    enabled_sources: number
    last_run_at: number | null
    last_data_at: number | null
    last_run_trigger: string | null
    partial_runs: number
    failed_runs: number
  }

  return {
    runs: row.runs,
    okRuns: row.ok_runs,
    items: row.items,
    topics: row.topics,
    digests: row.digests,
    sources: row.sources,
    enabledSources: row.enabled_sources,
    lastRunAt: row.last_run_at,
    lastDataAt: row.last_data_at,
    lastRunTrigger: row.last_run_trigger,
    partialRuns: row.partial_runs,
    failedRuns: row.failed_runs,
  }
}

export interface SourceContribution {
  readonly sourceId: string
  readonly sourceName: string
  readonly itemCount: number
  readonly topicCount: number
}

export function countSources(database: HotlensDatabase): number {
  const row = database.sqlite.prepare('SELECT COUNT(*) AS c FROM sources').get() as { c: number }
  return row.c
}

export function listSourceContribution(
  database: HotlensDatabase,
  limit = 10,
): SourceContribution[] {

  const limited = Number.isFinite(limit)
  const sql =
    `SELECT s.id AS sourceId, s.name AS sourceName,
            COUNT(DISTINCT i.id) AS itemCount,
            COUNT(DISTINCT ti.topic_id) AS topicCount
       FROM sources s
       LEFT JOIN items i ON i.source_id = s.id
       LEFT JOIN topic_items ti ON ti.item_id = i.id
      GROUP BY s.id
      ORDER BY topicCount DESC, itemCount DESC, s.name ASC` + (limited ? ' LIMIT ?' : '')

  const statement = database.sqlite.prepare(sql)
  return (limited
    ? statement.all(Math.max(1, limit))
    : statement.all()) as SourceContribution[]
}

export function countDigestsSince(database: HotlensDatabase, since: number): number {
  const row = database.sqlite
    .prepare('SELECT COUNT(*) AS c FROM digests WHERE started_at >= ?')
    .get(Math.floor(since)) as { c: number }
  return row.c
}

export function getLatestDigestStartedAt(database: HotlensDatabase): number | null {
  const row = database.sqlite.prepare('SELECT MAX(started_at) AS at FROM digests').get() as {
    at: number | null
  }
  return row.at ?? null
}

export function countPushedDigests(database: HotlensDatabase): number {
  const row = database.sqlite
    .prepare("SELECT COUNT(*) AS c FROM digests WHERE pushed_to IS NOT NULL AND pushed_to <> ''")
    .get() as { c: number }
  return row.c
}

export function countDigests(database: HotlensDatabase): number {
  const row = database.sqlite.prepare('SELECT COUNT(*) AS c FROM digests').get() as { c: number }
  return row.c
}

export function getDigestById(database: HotlensDatabase, id: number) {
  return database.db.select().from(digests).where(eq(digests.id, id)).get()
}

export function markDigestPushed(
  database: HotlensDatabase,
  digestId: number,
  pushedTo: string,
): void {
  database.sqlite.prepare('UPDATE digests SET pushed_to = ? WHERE id = ?').run(pushedTo, digestId)
}

export function listDigests(
  database: HotlensDatabase,
  limit = 20,
  offset = 0,
) {
  return database.db
    .select()
    .from(digests)
    .orderBy(desc(digests.id))
    .limit(Math.max(1, limit))
    .offset(Math.max(0, offset))
    .all()
}

export interface DigestRowSummary {
  readonly id: number
  readonly window: string
  readonly startedAt: number
  readonly endedAt: number
  readonly topicIds: string
  readonly pushedTo: string | null

  readonly markdown: string
}

export function listDigestsByWindow(
  database: HotlensDatabase,
  window: string,
  limit = 100,
  offset = 0,
): DigestRowSummary[] {
  return database.sqlite
    .prepare(
      `SELECT id, window, started_at, ended_at, topic_ids, pushed_to, markdown
       FROM digests WHERE window = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(window, Math.max(1, limit), Math.max(0, offset))
    .map((row) => {
      const typed = row as {
        id: number
        window: string
        started_at: number
        ended_at: number
        topic_ids: string
        pushed_to: string | null
        markdown: string
      }
      return {
        id: typed.id,
        window: typed.window,
        startedAt: typed.started_at,
        endedAt: typed.ended_at,
        topicIds: typed.topic_ids,
        pushedTo: typed.pushed_to,
        markdown: typed.markdown,
      }
    })
}

export function countDigestsByWindow(database: HotlensDatabase, window: string): number {
  const row = database.sqlite
    .prepare('SELECT COUNT(*) AS c FROM digests WHERE window = ?')
    .get(window) as { c: number }
  return row.c
}

export type BoardOrder = 'score' | 'heat' | 'time'

function boardOrderSql(order: BoardOrder | undefined): string {
  switch (order) {
    case 'heat':
      return 'heat DESC, score DESC, last_seen_at DESC, id DESC'
    case 'time':

      return 'last_seen_at DESC, first_seen_at DESC, score DESC, id DESC'
    case 'score':
    default:
      return 'score DESC, last_seen_at DESC, id DESC'
  }
}

export interface BoardTopic {
  readonly id: string
  readonly canonicalTitle: string
  readonly canonicalUrl: string
  readonly firstSeenAt: number
  readonly lastSeenAt: number
  readonly heat: number
  readonly platformCount: number
  readonly score: number
  readonly status: string

  readonly members: readonly {
    readonly sourceId: string
    readonly title: string
    readonly url: string
    readonly publishedAt: number | null
  }[]
}

export interface TopicLifecycle {
  readonly active: number
  readonly faded: number

  readonly avgLifetimeHours: number | null
}

export function getTopicLifecycle(database: HotlensDatabase): TopicLifecycle {
  const counts = database.sqlite
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'faded' THEN 1 ELSE 0 END) AS faded
       FROM topics`,
    )
    .get() as { active: number | null; faded: number | null }

  const span = database.sqlite
    .prepare('SELECT AVG(last_seen_at - first_seen_at) AS avg_span, COUNT(*) AS total FROM topics')
    .get() as { avg_span: number | null; total: number }

  return {
    active: counts.active ?? 0,
    faded: counts.faded ?? 0,
    avgLifetimeHours: span.total === 0 || span.avg_span === null ? null : span.avg_span / 3600,
  }
}

export function fadeStaleTopics(
  database: HotlensDatabase,
  options: { now: number; afterHours: number },
): number {
  const cutoff = options.now - Math.max(1, options.afterHours) * 3600

  return database.sqlite
    .prepare("UPDATE topics SET status = 'faded' WHERE status = 'active' AND last_seen_at < ?")
    .run(cutoff).changes
}

export interface LastFailure {
  readonly message: string
  readonly code: string | null
}

export function listLastFailureDetails(database: HotlensDatabase): Map<string, LastFailure> {
  const rows = database.sqlite
    .prepare(
      `SELECT rs.source_id, rs.message, rs.error_code
       FROM run_sources rs
       JOIN (
         SELECT source_id, MAX(fetched_at) AS latest
         FROM run_sources
         WHERE status <> 'ok' AND message IS NOT NULL
         GROUP BY source_id
       ) last ON last.source_id = rs.source_id AND last.latest = rs.fetched_at
       WHERE rs.status <> 'ok' AND rs.message IS NOT NULL`,
    )
    .all() as { source_id: string; message: string; error_code: string | null }[]

  const map = new Map<string, LastFailure>()
  for (const row of rows) {
    map.set(row.source_id, { message: row.message, code: row.error_code })
  }
  return map
}

export function listLastFailureMessages(database: HotlensDatabase): Map<string, string> {
  const map = new Map<string, string>()
  for (const [sourceId, failure] of listLastFailureDetails(database)) {
    map.set(sourceId, failure.message)
  }
  return map
}

export interface TopicDay {

  readonly day: string
  readonly topicCount: number
}

export function listTopicDays(database: HotlensDatabase): TopicDay[] {
  const rows = database.sqlite
    .prepare(
      `SELECT date(first_seen_at, 'unixepoch') AS day, COUNT(*) AS topic_count
       FROM topics
       GROUP BY day
       ORDER BY day DESC`,
    )
    .all() as { day: string; topic_count: number }[]

  return rows.map((row) => ({ day: row.day, topicCount: row.topic_count }))
}

interface TopicFilterOptions {

  readonly status?: string

  readonly day?: string

  readonly lastSeenSince?: number
}

function buildTopicFilterClause(options: TopicFilterOptions, params: (string | number)[]): string {
  const status = options.status ?? 'active'
  const clauses: string[] = []
  if (status !== 'any') {
    clauses.push('status = ?')
    params.push(status)
  }
  if (options.day !== undefined) {
    clauses.push("date(first_seen_at, 'unixepoch') = ?")
    params.push(options.day)
  }
  if (options.lastSeenSince !== undefined) {
    clauses.push('last_seen_at >= ?')
    params.push(options.lastSeenSince)
  }
  return clauses.length === 0 ? '1 = 1' : clauses.join(' AND ')
}

interface BoardTopicRow {
  readonly id: string
  readonly canonical_title: string
  readonly canonical_url: string
  readonly first_seen_at: number
  readonly last_seen_at: number
  readonly heat: number
  readonly platform_count: number
  readonly score: number
  readonly status: string
}

function hydrateBoardTopics(
  database: HotlensDatabase,
  rows: readonly BoardTopicRow[],
): BoardTopic[] {
  if (rows.length === 0) return []

  const placeholders = rows.map(() => '?').join(',')
  const memberRows = database.sqlite
    .prepare(
      `SELECT t.topic_id, i.source_id, i.title, i.url, i.published_at
       FROM topic_items t JOIN items i ON i.id = t.item_id
       WHERE t.topic_id IN (${placeholders})
       ORDER BY i.published_at`,
    )
    .all(...rows.map((row) => row.id)) as {
    topic_id: string
    source_id: string
    title: string
    url: string
    published_at: number | null
  }[]

  type BoardMember = BoardTopic['members'][number]
  const byTopic = new Map<string, BoardMember[]>()
  for (const row of memberRows) {
    const list = byTopic.get(row.topic_id)
    const member = {
      sourceId: row.source_id,
      title: row.title,
      url: row.url,
      publishedAt: row.published_at,
    }
    if (list === undefined) {
      byTopic.set(row.topic_id, [member])
    } else {
      list.push(member)
    }
  }

  return rows.map((row) => ({
    id: row.id,
    canonicalTitle: row.canonical_title,
    canonicalUrl: row.canonical_url,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    heat: row.heat,
    platformCount: row.platform_count,
    score: row.score,
    status: row.status,
    members: [...(byTopic.get(row.id) ?? [])],
  }))
}

export function listTopicsForSource(
  database: HotlensDatabase,
  sourceId: string,
): BoardTopic[] {
  const rows = database.sqlite
    .prepare(
      `SELECT id, canonical_title, canonical_url, first_seen_at, last_seen_at,
              heat, platform_count, score, status
       FROM topics
       WHERE EXISTS (
         SELECT 1 FROM topic_items t JOIN items i ON i.id = t.item_id
         WHERE t.topic_id = topics.id AND i.source_id = ?
       )
       ORDER BY ${boardOrderSql(undefined)}`,
    )
    .all(sourceId) as BoardTopicRow[]

  return hydrateBoardTopics(database, rows)
}

export interface TopicRef {
  readonly id: string
  readonly lastSeenAt: number
}

export function listEveryTopicRef(database: HotlensDatabase): TopicRef[] {
  const rows = database.sqlite
    .prepare('SELECT id, last_seen_at FROM topics ORDER BY score DESC, last_seen_at DESC')
    .all() as { id: string; last_seen_at: number }[]
  return rows.map((row) => ({ id: row.id, lastSeenAt: row.last_seen_at }))
}

export function listBoardTopics(
  database: HotlensDatabase,
  options: {
    limit?: number
    offset?: number
    status?: string

    orderBy?: BoardOrder

    day?: string

    lastSeenSince?: number
  } = {},
): BoardTopic[] {
  const limit = Math.max(1, options.limit ?? 50)
  const offset = Math.max(0, options.offset ?? 0)

  const status = options.status ?? 'active'

  const params: (string | number)[] = []
  const whereClause = buildTopicFilterClause({ status, ...options }, params)
  params.push(limit, offset)

  const rows = database.sqlite
    .prepare(
      `SELECT id, canonical_title, canonical_url, first_seen_at, last_seen_at,
              heat, platform_count, score, status
       FROM topics WHERE ${whereClause}
       ORDER BY ${boardOrderSql(options.orderBy)} LIMIT ? OFFSET ?`,
    )
    .all(...params) as {
    id: string
    canonical_title: string
    canonical_url: string
    first_seen_at: number
    last_seen_at: number
    heat: number
    platform_count: number
    score: number
    status: string
  }[]

  return hydrateBoardTopics(database, rows)
}

export interface StreamItem {
  readonly id: string
  readonly sourceId: string
  readonly sourceName: string

  readonly externalId: string
  readonly title: string
  readonly url: string
  readonly summary: string | null
  readonly publishedAt: number | null
  readonly fetchedAt: number
  readonly topicId: string | null

  readonly tags: readonly string[]

  readonly attachments: readonly { url: string; type?: string; size?: number }[]
}

export function listStreamItems(
  database: HotlensDatabase,
  options: {
    limit?: number
    offset?: number
    sourceId?: string
    category?: string
    tag?: string
  } = {},
): StreamItem[] {
  const limit = Math.max(1, options.limit ?? 60)
  const offset = Math.max(0, options.offset ?? 0)

  const rows = database.sqlite
    .prepare(
      `SELECT i.id, i.source_id, s.name AS source_name, i.external_id, i.title, i.url, i.summary,
              i.published_at, i.fetched_at, i.topic_id, i.tags, i.attachments
       FROM items i LEFT JOIN sources s ON s.id = i.source_id
       WHERE (? IS NULL OR i.source_id = ?)
         AND (? IS NULL OR s.category = ?)
         -- tags 是 JSON 数组文本，用带引号的片段匹配，避免子串误命中
         AND (? IS NULL OR i.tags LIKE ?)
       ORDER BY COALESCE(i.published_at, i.fetched_at) DESC
       LIMIT ? OFFSET ?`,
    )
    .all(
      options.sourceId ?? null,
      options.sourceId ?? null,
      options.category ?? null,
      options.category ?? null,
      options.tag ?? null,
      options.tag === undefined ? null : '%"' + options.tag + '"%',
      limit,
      offset,
    ) as {
    id: string
    source_id: string
    source_name: string | null
    external_id: string
    title: string
    url: string
    summary: string | null
    published_at: number | null
    fetched_at: number
    topic_id: string | null
    tags: string | null
    attachments: string | null
  }[]

  return rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name ?? row.source_id,
    externalId: row.external_id,
    title: row.title,
    url: row.url,
    summary: row.summary,

    tags: parseTags(row.tags),
    attachments: parseAttachments(row.attachments),
    publishedAt: row.published_at,
    fetchedAt: row.fetched_at,
    topicId: row.topic_id,
  }))
}

export function countStreamItems(
  database: HotlensDatabase,
  options: { sourceId?: string; category?: string; tag?: string } = {},
): number {
  const row = database.sqlite
    .prepare(
      `SELECT COUNT(*) AS c FROM items i LEFT JOIN sources s ON s.id = i.source_id
       WHERE (? IS NULL OR i.source_id = ?)
         AND (? IS NULL OR s.category = ?)
         AND (? IS NULL OR (json_valid(i.tags) AND EXISTS (
               SELECT 1 FROM json_each(i.tags) j WHERE j.value = ?
             )))`,
    )
    .get(
      options.sourceId ?? null,
      options.sourceId ?? null,
      options.category ?? null,
      options.category ?? null,
      options.tag ?? null,
      options.tag ?? null,
    ) as { c: number }
  return row.c
}

export interface SourceHeadline {
  readonly id: string
  readonly sourceId: string
  readonly sourceName: string
  readonly category: string
  readonly title: string
  readonly url: string
  readonly publishedAt: number | null

  readonly rankInSource: number | null
}

export function listHeadlinesBySource(
  database: HotlensDatabase,
  options: { perSource?: number } = {},
): SourceHeadline[] {
  const perSource = Math.max(1, options.perSource ?? 3)

  const rows = database.sqlite
    .prepare(
      `WITH ranked AS (
         SELECT i.id, i.source_id, s.name AS source_name, s.category AS category,
                i.title, i.url, i.published_at,
                CAST(json_extract(i.metrics, '$.rank') AS INTEGER) AS rank_in_source,
                CAST(json_extract(i.metrics, '$.heat') AS REAL) AS heat,
                ROW_NUMBER() OVER (
                  PARTITION BY i.source_id
                  ORDER BY COALESCE(CAST(json_extract(i.metrics, '$.rank') AS INTEGER), 9999),
                           COALESCE(CAST(json_extract(i.metrics, '$.heat') AS REAL), 0) DESC,
                           i.fetched_at DESC
                ) AS rn
         FROM items i
         LEFT JOIN sources s ON s.id = i.source_id
         WHERE i.topic_id IS NULL
       )
       SELECT id, source_id, source_name, category, title, url, published_at, rank_in_source
       FROM ranked
       WHERE rn <= ?
       ORDER BY source_name, rn`,
    )
    .all(perSource) as {
    id: string
    source_id: string
    source_name: string | null
    category: string | null
    title: string
    url: string
    published_at: number | null
    rank_in_source: number | null
  }[]

  return rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name ?? row.source_id,
    category: row.category ?? 'general',
    title: row.title,
    url: row.url,
    publishedAt: row.published_at,
    rankInSource: row.rank_in_source,
  }))
}

export interface SourceWithCount {
  readonly id: string
  readonly name: string
  readonly category: string
  readonly kind: string
  readonly itemCount: number
}

export interface SourceSummary {
  readonly id: string
  readonly name: string
  readonly kind: string
  readonly url: string
  readonly category: string
  readonly weight: number
  readonly intervalMin: number
  readonly enabled: number
  readonly itemCount: number
}

export function listSourceSummaries(database: HotlensDatabase): SourceSummary[] {
  const rows = database.sqlite
    .prepare(
      `SELECT s.id AS id, s.name AS name, s.kind AS kind, s.url AS url,
              s.category AS category, s.weight AS weight, s.interval_min AS interval_min,
              s.enabled AS enabled,
              (SELECT COUNT(*) FROM items i WHERE i.source_id = s.id) AS item_count
       FROM sources s ORDER BY s.id`,
    )
    .all() as {
    id: string
    name: string
    kind: string
    url: string
    category: string
    weight: number
    interval_min: number
    enabled: number
    item_count: number
  }[]

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    url: row.url,
    category: row.category,
    weight: row.weight,
    intervalMin: row.interval_min,
    enabled: row.enabled,
    itemCount: row.item_count,
  }))
}

export function listSourcesWithCounts(database: HotlensDatabase): SourceWithCount[] {
  const rows = database.sqlite
    .prepare(
      `SELECT s.id AS id, s.name AS name, s.category AS category, s.kind AS kind,
              (SELECT COUNT(*) FROM items i WHERE i.source_id = s.id) AS item_count
       FROM sources s
       WHERE (SELECT COUNT(*) FROM items i WHERE i.source_id = s.id) > 0
       ORDER BY item_count DESC, s.id ASC`,
    )
    .all() as { id: string; name: string; category: string; kind: string; item_count: number }[]

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    kind: row.kind,
    itemCount: row.item_count,
  }))
}

export interface CategorySummary {
  readonly slug: string

  readonly sourceCount: number

  readonly itemCount: number

  readonly latestItemAt: number | null
}

export function listCategories(database: HotlensDatabase): CategorySummary[] {
  const rows = database.sqlite
    .prepare(
      `SELECT s.category AS slug,
              COUNT(DISTINCT s.id) AS source_count,
              (SELECT COUNT(*) FROM items i
                 JOIN sources s2 ON s2.id = i.source_id
                WHERE s2.category = s.category) AS item_count,
              (SELECT MAX(i.fetched_at) FROM items i
                 JOIN sources s2 ON s2.id = i.source_id
                WHERE s2.category = s.category) AS latest_item_at
       FROM sources s
       GROUP BY s.category
       ORDER BY item_count DESC, slug ASC`,
    )
    .all() as {
      slug: string
      source_count: number
      item_count: number
      latest_item_at: number | null
    }[]

  return rows.map((row) => ({
    slug: row.slug,
    sourceCount: row.source_count,
    itemCount: row.item_count,
    latestItemAt: row.latest_item_at ?? null,
  }))
}

export function countBoardTopics(
  database: HotlensDatabase,
  status = 'active',
  day?: string,

  lastSeenSince?: number,
): number {
  const params: (string | number)[] = []
  const whereClause = buildTopicFilterClause(
    { status, ...(day === undefined ? {} : { day }), ...(lastSeenSince === undefined ? {} : { lastSeenSince }) },
    params,
  )
  const row = database.sqlite
    .prepare('SELECT COUNT(*) AS c FROM topics WHERE ' + whereClause)
    .get(...params) as { c: number }
  return row.c
}

export interface SourceCandidateRecord {
  readonly id: number
  readonly siteUrl: string
  readonly feedUrl: string
  readonly title: string
  readonly kind: string
  readonly score: number
  readonly status: string
  readonly reasons: readonly string[]
  readonly discoveredAt: number
  readonly updatedAt: number
}

export function upsertSourceCandidate(
  database: HotlensDatabase,
  candidate: {
    siteUrl: string
    feedUrl: string
    title: string
    kind: string
    score: number
    status: string
    reasons: readonly string[]
    discoveredAt: number
  },
): number {
  const at = Math.floor(Date.now() / 1000)
  database.sqlite
    .prepare(
      `INSERT INTO source_candidates (site_url, feed_url, title, kind, score, status, reasons, discovered_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(feed_url) DO UPDATE SET
         site_url = excluded.site_url,
         title = excluded.title,
         kind = excluded.kind,
         score = excluded.score,
         reasons = excluded.reasons,
         updated_at = excluded.updated_at`,
    )
    .run(
      candidate.siteUrl,
      candidate.feedUrl,
      candidate.title,
      candidate.kind,
      candidate.score,
      candidate.status,
      JSON.stringify(candidate.reasons),
      candidate.discoveredAt,
      at,
    )
  const row = database.sqlite
    .prepare('SELECT id FROM source_candidates WHERE feed_url = ?')
    .get(candidate.feedUrl) as { id: number }
  return row.id
}

export function listSourceCandidates(
  database: HotlensDatabase,
  status?: string,
): SourceCandidateRecord[] {
  const rows = (
    status === undefined
      ? database.sqlite
          .prepare('SELECT * FROM source_candidates ORDER BY score DESC, id DESC')
          .all()
      : database.sqlite
          .prepare('SELECT * FROM source_candidates WHERE status = ? ORDER BY score DESC, id DESC')
          .all(status)
  ) as {
    id: number
    site_url: string
    feed_url: string
    title: string
    kind: string
    score: number
    status: string
    reasons: string
    discovered_at: number
    updated_at: number
  }[]

  return rows.map((row) => {
    let reasons: string[] = []
    try {
      const parsed = JSON.parse(row.reasons) as unknown
      if (Array.isArray(parsed)) reasons = parsed.filter((item): item is string => typeof item === 'string')
    } catch {
      reasons = []
    }
    return {
      id: row.id,
      siteUrl: row.site_url,
      feedUrl: row.feed_url,
      title: row.title,
      kind: row.kind,
      score: row.score,
      status: row.status,
      reasons,
      discoveredAt: row.discovered_at,
      updatedAt: row.updated_at,
    }
  })
}

export function setSourceCandidateStatus(
  database: HotlensDatabase,
  feedUrl: string,
  status: string,
): void {
  database.sqlite
    .prepare('UPDATE source_candidates SET status = ?, updated_at = ? WHERE feed_url = ?')
    .run(status, Math.floor(Date.now() / 1000), feedUrl)
}

export function recordSourceAudit(
  database: HotlensDatabase,
  entry: { sourceId: string | null; feedUrl: string; action: string; reason: string; at?: number },
): void {
  database.sqlite
    .prepare('INSERT INTO source_audit (source_id, feed_url, action, reason, at) VALUES (?, ?, ?, ?, ?)')
    .run(entry.sourceId, entry.feedUrl, entry.action, entry.reason, entry.at ?? Math.floor(Date.now() / 1000))
}

export function listSourceAudit(
  database: HotlensDatabase,
  limit = 50,
): { id: number; sourceId: string | null; feedUrl: string; action: string; reason: string; at: number }[] {
  const rows = database.sqlite
    .prepare('SELECT * FROM source_audit ORDER BY at DESC, id DESC LIMIT ?')
    .all(limit) as {
    id: number
    source_id: string | null
    feed_url: string
    action: string
    reason: string
    at: number
  }[]
  return rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    feedUrl: row.feed_url,
    action: row.action,
    reason: row.reason,
    at: row.at,
  }))
}

export function countSourceAudit(
  database: HotlensDatabase,
  action: string,
  sinceAt = 0,
): number {
  const row = database.sqlite
    .prepare('SELECT COUNT(*) AS c FROM source_audit WHERE action = ? AND at >= ?')
    .get(action, sinceAt) as { c: number }
  return row.c
}

export function listSourceAuditTimes(
  database: HotlensDatabase,
  action: string,
  sinceAt = 0,
): number[] {
  const rows = database.sqlite
    .prepare('SELECT at FROM source_audit WHERE action = ? AND at >= ? ORDER BY at')
    .all(action, sinceAt) as { at: number }[]
  return rows.map((row) => row.at)
}

export function findSourceAudit(
  database: HotlensDatabase,
  sourceId: string,
  action: string,
): { id: number; sourceId: string | null; feedUrl: string; action: string; reason: string; at: number } | null {
  const row = database.sqlite
    .prepare('SELECT * FROM source_audit WHERE source_id = ? AND action = ? ORDER BY at DESC, id DESC LIMIT 1')
    .get(sourceId, action) as
    | { id: number; source_id: string | null; feed_url: string; action: string; reason: string; at: number }
    | undefined
  if (row === undefined) return null
  return {
    id: row.id,
    sourceId: row.source_id,
    feedUrl: row.feed_url,
    action: row.action,
    reason: row.reason,
    at: row.at,
  }
}

export interface DeliveryRecord {
  readonly id: number
  readonly digestId: number
  readonly channel: string
  readonly url: string
  readonly status: 'sent' | 'dead'
  readonly attempts: number
  readonly lastError: string | null
  readonly at: number
}

export function recordDelivery(
  database: HotlensDatabase,
  input: {
    readonly digestId: number
    readonly channel: string
    readonly url: string
    readonly status: 'sent' | 'dead'
    readonly attempts: number
    readonly lastError: string | null
    readonly at: number
  },
): void {
  database.sqlite
    .prepare(
      `INSERT INTO deliveries (digest_id, channel, url, status, attempts, last_error, at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(digest_id, channel) DO UPDATE SET
         url = excluded.url,
         status = excluded.status,
         attempts = excluded.attempts,
         last_error = excluded.last_error,
         at = excluded.at`,
    )
    .run(input.digestId, input.channel, input.url, input.status, input.attempts, input.lastError, input.at)
}

export function listDeliveries(
  database: HotlensDatabase,
  status: 'sent' | 'dead' | 'all' = 'dead',
  limit = 50,
): DeliveryRecord[] {
  const rows = database.sqlite
    .prepare(
      `SELECT id, digest_id, channel, url, status, attempts, last_error, at
       FROM deliveries ${status === 'all' ? '' : 'WHERE status = ?'}
       ORDER BY at DESC, id DESC LIMIT ?`,
    )
    .all(...(status === 'all' ? [Math.max(1, limit)] : [status, Math.max(1, limit)])) as Array<{
    id: number
    digest_id: number
    channel: string
    url: string
    status: 'sent' | 'dead'
    attempts: number
    last_error: string | null
    at: number
  }>
  return rows.map((row) => ({
    id: row.id,
    digestId: row.digest_id,
    channel: row.channel,
    url: row.url,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    at: row.at,
  }))
}

export function getDelivery(database: HotlensDatabase, id: number): DeliveryRecord | undefined {
  return listDeliveries(database, 'all', 1_000_000).find((row) => row.id === id)
}
