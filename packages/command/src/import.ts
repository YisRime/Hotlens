import { readFileSync } from 'node:fs'

import { fingerprintOf } from '@hotlens/core'
import type { HotlensDatabase } from '@hotlens/database'
import { BackupBundleSchema } from '@hotlens/util'

import { printJson } from './output'
import { resolveUserPath } from './paths'

export function runImport(
  database: HotlensDatabase,
  options: { from: string; json: boolean; dryRun?: boolean },
): number {

  const source = resolveUserPath(options.from)
  let raw: string
  try {
    raw = readFileSync(source, 'utf8')
  } catch {
    process.stderr.write('读不到文件: ' + source + '\n')
    return 1
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    process.stderr.write('不是合法的 JSON: ' + options.from + '\n')
    return 1
  }

  const result = BackupBundleSchema.safeParse(parsed)
  if (!result.success) {
    const issue = result.error.issues[0]
    process.stderr.write(
      '备份结构不对（' + (issue?.path.join('.') ?? '') + '）：' + (issue?.message ?? '') + '\n',
    )
    return 1
  }

  const backup = result.data
  const counts = { sources: 0, topics: 0, items: 0, digests: 0, filters: 0, topicItems: 0, topicMetrics: 0, runs: 0, runSources: 0 }

  const insertSource = database.sqlite.prepare(
    `INSERT INTO sources (id, name, kind, url, category, weight, interval_min, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, kind = excluded.kind,
       url = excluded.url, category = excluded.category, weight = excluded.weight,
       interval_min = excluded.interval_min, enabled = excluded.enabled`,
  )
  const insertTopic = database.sqlite.prepare(
    `INSERT INTO topics (id, canonical_title, canonical_url, first_seen_at, last_seen_at,
       heat, platform_count, score, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET canonical_title = excluded.canonical_title,
       canonical_url = excluded.canonical_url, last_seen_at = excluded.last_seen_at,
       heat = excluded.heat, platform_count = excluded.platform_count,
       score = excluded.score, status = excluded.status`,
  )
  const insertItem = database.sqlite.prepare(
    `INSERT INTO items (id, source_id, external_id, title, url, summary, published_at,
       fetched_at, fingerprint, topic_id, tags, attachments)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, url = excluded.url,
       summary = excluded.summary, published_at = excluded.published_at,
       fetched_at = excluded.fetched_at, topic_id = excluded.topic_id,
       tags = excluded.tags, attachments = excluded.attachments`,
  )

  const insertTopicMetric = database.sqlite.prepare(
    'INSERT INTO topic_metrics (topic_id, at, heat, platforms) VALUES (?, ?, ?, ?)',
  )

  const insertRun = database.sqlite.prepare(
    `INSERT INTO runs (id, trigger, started_at, finished_at, status, item_count, topic_count)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET trigger = excluded.trigger, started_at = excluded.started_at,
       finished_at = excluded.finished_at, status = excluded.status,
       item_count = excluded.item_count, topic_count = excluded.topic_count`,
  )
  const insertRunSource = database.sqlite.prepare(
    `INSERT INTO run_sources (run_id, source_id, status, item_count, ms, message, error_code, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )

  const insertFilter = database.sqlite.prepare(
    `INSERT INTO filters (id, kind, term, weight, enabled, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, term = excluded.term,
       weight = excluded.weight, enabled = excluded.enabled`,
  )
  const insertTopicItem = database.sqlite.prepare(
    'INSERT OR IGNORE INTO topic_items (topic_id, item_id) VALUES (?, ?)',
  )

  const insertDigest = database.sqlite.prepare(
    `INSERT INTO digests (id, window, started_at, ended_at, markdown, topic_ids, pushed_to, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET window = excluded.window, started_at = excluded.started_at,
       ended_at = excluded.ended_at, markdown = excluded.markdown,
       topic_ids = excluded.topic_ids, pushed_to = excluded.pushed_to`,
  )

  const apply = database.sqlite.transaction(() => {
    for (const source of backup.sources) {
      insertSource.run(
        source.id,
        source.name,
        source.kind,
        source.url,
        source.category ?? 'general',
        source.weight ?? 1,
        source.intervalMin ?? 30,
        source.enabled === false ? 0 : 1,
      )
      counts.sources += 1
    }

    for (const topic of backup.topics) {
      insertTopic.run(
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
      counts.topics += 1
    }

    for (const item of backup.items) {

      insertItem.run(
        item.id,
        item.sourceId,
        item.externalId ?? item.id,
        item.title,
        item.url,
        item.summary,
        item.publishedAt,
        item.fetchedAt,
        fingerprintOf(item.title),
        item.topicId,
        item.tags === undefined || item.tags.length === 0 ? null : JSON.stringify(item.tags),
        item.attachments === undefined || item.attachments.length === 0
          ? null
          : JSON.stringify(item.attachments),
      )
      counts.items += 1
    }

    for (const point of backup.topicMetrics ?? []) {
      insertTopicMetric.run(point.topicId, point.at, point.heat, point.platforms)
      counts.topicMetrics += 1
    }

    for (const run of backup.runs ?? []) {
      insertRun.run(
        run.id,
        run.trigger,
        run.startedAt,
        run.finishedAt ?? null,
        run.status,
        run.itemCount ?? 0,
        run.topicCount ?? 0,
      )
      counts.runs += 1
    }

    for (const entry of backup.runSources ?? []) {
      insertRunSource.run(
        entry.runId,
        entry.sourceId,
        entry.status,
        entry.itemCount ?? 0,
        entry.ms ?? null,
        entry.message ?? null,
        entry.errorCode ?? null,
        entry.fetchedAt,
      )
      counts.runSources += 1
    }

    for (const [index, filter] of (backup.filters ?? []).entries()) {

      insertFilter.run(
        filter.id ?? index + 1,
        filter.kind,
        filter.term,
        filter.weight ?? 1,
        filter.enabled === false ? 0 : 1,
        filter.createdAt ?? Math.floor(Date.now() / 1000),
      )
      counts.filters += 1
    }

    for (const link of backup.topicItems ?? []) {
      insertTopicItem.run(link.topicId, link.itemId)
      counts.topicItems += 1
    }

    for (const digest of backup.digests ?? []) {
      insertDigest.run(
        digest.id,
        digest.window,
        digest.startedAt,
        digest.endedAt,
        digest.markdown,
        digest.topicIds,
        digest.pushedTo ?? null,
        digest.createdAt ?? Math.floor(Date.now() / 1000),
      )
      counts.digests += 1
    }
  })

  const DRY_RUN = Symbol('dry-run')
  try {
    if (options.dryRun === true) {
      database.sqlite.transaction(() => {
        apply()
        throw DRY_RUN
      })()
    } else {
      apply()
    }
  } catch (error) {
    if (error !== DRY_RUN) throw error
  }

  if (options.json) {
    printJson({ imported: counts, dryRun: options.dryRun === true })
    return 0
  }

  if (options.dryRun === true) process.stdout.write('（dry-run：未写入）这份备份可以导入，预计：\n')

  const verb = options.dryRun === true ? '将导入 ' : '已导入 '
  process.stdout.write(
    verb +
      String(counts.sources) +
      ' 个源 / ' +
      String(counts.topics) +
      ' 个话题 / ' +
      String(counts.items) +
      ' 条条目\n',
  )
  process.stdout.write(
    '        ' +
      String(counts.digests) +
      ' 份日报 / ' +
      String(counts.filters) +
      ' 条规则 / ' +
      String(counts.topicItems) +
      ' 条话题归属\n',
  )
  process.stdout.write(
    '        ' +
      String(counts.topicMetrics) +
      ' 条热度采样 / ' +
      String(counts.runs) +
      ' 轮运行 / ' +
      String(counts.runSources) +
      ' 条单源结果\n',
  )
  return 0
}
