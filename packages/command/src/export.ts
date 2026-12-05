import { renameSync, writeFileSync } from 'node:fs'

import {
  digestsToCsv,
  itemsToCsv,
  runsToCsv,
  sourcesToCsv,
  tagsToCsv,
  topicsToCsv,
} from '@hotlens/core'
import { countStringArray } from '@hotlens/util'

import { resolveUserPath } from './paths'

import {
  listBoardTopics,
  listSourceSummaries,
  listSources,
  listStreamItems,
  listDigests,
  listFilters,
  listTagCounts,
  type HotlensDatabase,
} from '@hotlens/database'

const TOPIC_LIMIT = 10_000
const ITEM_LIMIT = 100_000
const DIGEST_LIMIT = 10_000
const METRIC_LIMIT = 20_000
const RUN_LIMIT = 5_000
const RUN_SOURCE_LIMIT = 20_000

export function runExport(
  database: HotlensDatabase,
  options: {
    out: string | undefined
    format?: 'json' | 'csv'
    what?: 'items' | 'topics' | 'sources' | 'digests' | 'runs' | 'tags'
  },
): number {
  const sources = listSources(database)

  const topics = listBoardTopics(database, { limit: TOPIC_LIMIT, status: 'any' })
  const items = listStreamItems(database, { limit: ITEM_LIMIT })

  const digestRows = listDigests(database, DIGEST_LIMIT)

  const filterRows = listFilters(database)
  const topicItemRows = database.sqlite
    .prepare('SELECT topic_id, item_id FROM topic_items')
    .all() as { topic_id: string; item_id: string }[]

  const metricRows = database.sqlite
    .prepare('SELECT topic_id, at, heat, platforms FROM topic_metrics ORDER BY id DESC LIMIT ?')
    .all(METRIC_LIMIT) as { topic_id: string; at: number; heat: number; platforms: number }[]

  const runRows = database.sqlite
    .prepare(
      'SELECT id, trigger, started_at, finished_at, status, item_count, topic_count FROM runs ORDER BY id DESC LIMIT ?',
    )
    .all(RUN_LIMIT) as {
    id: number
    trigger: string
    started_at: number
    finished_at: number | null
    status: string
    item_count: number
    topic_count: number
  }[]
  const runSourceRows = database.sqlite
    .prepare(
      'SELECT run_id, source_id, status, item_count, ms, message, error_code, fetched_at FROM run_sources ORDER BY id DESC LIMIT ?',
    )
    .all(RUN_SOURCE_LIMIT) as {
    run_id: number
    source_id: string
    status: string
    item_count: number
    ms: number | null
    message: string | null
    error_code: string | null
    fetched_at: number
  }[]

  const payload = {
    exportedAt: Math.floor(Date.now() / 1000),
    counts: {
      sources: sources.length,
      topics: topics.length,
      items: items.length,
      digests: digestRows.length,
      filters: filterRows.length,
      topicItems: topicItemRows.length,
      topicMetrics: metricRows.length,
      runs: runRows.length,
      runSources: runSourceRows.length,
    },
    sources,
    topics,
    items,
    filters: filterRows.map((row) => ({
      id: row.id,
      kind: row.kind,
      term: row.term,
      weight: row.weight,
      enabled: row.enabled,
      createdAt: row.createdAt,
    })),
    topicItems: topicItemRows.map((row) => ({ topicId: row.topic_id, itemId: row.item_id })),
    topicMetrics: metricRows.map((row) => ({
      topicId: row.topic_id,
      at: row.at,
      heat: row.heat,
      platforms: row.platforms,
    })),
    runs: runRows.map((row) => ({
      id: row.id,
      trigger: row.trigger,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      status: row.status,
      itemCount: row.item_count,
      topicCount: row.topic_count,
    })),
    runSources: runSourceRows.map((row) => ({
      runId: row.run_id,
      sourceId: row.source_id,
      status: row.status,
      itemCount: row.item_count,
      ms: row.ms,
      message: row.message,
      errorCode: row.error_code,
      fetchedAt: row.fetched_at,
    })),
    digests: digestRows.map((row) => ({
      id: row.id,
      window: row.window,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      markdown: row.markdown,
      topicIds: row.topicIds,
      pushedTo: row.pushedTo,
      createdAt: row.createdAt,
    })),
  }

  const text =
    options.format !== 'csv'
      ? JSON.stringify(payload, null, 2) + '\n'
      : options.what === 'topics'
        ? topicsToCsv(topics)
        : options.what === 'sources'
          ? sourcesToCsv(listSourceSummaries(database))
          : options.what === 'digests'
            ? digestsToCsv(
                digestRows.map((row) => ({
                  id: row.id,
                  window: row.window,
                  startedAt: row.startedAt,
                  endedAt: row.endedAt,
                  topicCount: countStringArray(row.topicIds),
                  pushedTo: row.pushedTo ?? '',
                  createdAt: row.createdAt,
                })),
              )
            : options.what === 'runs'
              ? runsToCsv(
                  runRows.map((row) => ({
                    id: row.id,
                    trigger: row.trigger,
                    startedAt: row.started_at,
                    finishedAt: row.finished_at,
                    status: row.status,
                    itemCount: row.item_count,
                    topicCount: row.topic_count,
                  })),
                )
              : options.what === 'tags'
                ? tagsToCsv(listTagCounts(database))
                : itemsToCsv(items)

  if (options.out === undefined) {
    process.stdout.write(text)
    return 0
  }

  const target = resolveUserPath(options.out)

  const temporary = target + '.tmp-' + String(process.pid)
  writeFileSync(temporary, text)
  renameSync(temporary, target)
  if (options.format === 'csv') {
    const rows =
      options.what === 'topics'
        ? payload.counts.topics
        : options.what === 'sources'
          ? payload.counts.sources
          : options.what === 'digests'
            ? payload.counts.digests
            : options.what === 'runs'
              ? payload.counts.runs
              : options.what === 'tags'
                ? listTagCounts(database).length
                : payload.counts.items
    const unit =
      options.what === 'topics'
        ? '个话题'
        : options.what === 'sources'
          ? '个源'
          : options.what === 'digests'
            ? '份日报'
            : options.what === 'runs'
              ? '轮运行'
              : options.what === 'tags'
                ? '个标签'
                : '条条目'
    process.stderr.write('已导出 CSV：' + String(rows) + ' ' + unit + ' → ' + target + '\n')
  } else {
    process.stderr.write(
      '已导出 ' +
        String(payload.counts.topics) +
        ' 个话题 / ' +
        String(payload.counts.items) +
        ' 条条目 / ' +
        String(payload.counts.sources) +
        ' 个源 / ' +
        String(payload.counts.digests) +
        ' 份日报 / ' +
        String(payload.counts.filters) +
        ' 条规则 / ' +
        String(payload.counts.topicItems) +
        ' 条归属 / ' +
        String(payload.counts.runs) +
        ' 轮运行 → ' +
        target +
        '\n',
    )
  }
  return 0
}
