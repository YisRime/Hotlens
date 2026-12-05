import { execSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  createDatabase,
  findWorkspaceRoot,
  listBoardTopics,
  listCollectionTopics,
  listDigests,
  resolveDatabasePath,
  type HotlensDatabase,
  listStreamItems,
} from '@hotlens/database'
import { countStringArray, err, ok, parseStringArray, type Result } from '@hotlens/util'

export const STATIC_TOPIC_LIMIT = 200

export const STATIC_SEARCH_LIMIT = 5000

const NEXT_OUT_DIR = 'out'

const SEARCH_INDEX_RELATIVE = 'packages/web/public/search-index.json'

interface TimestampedRow {
  readonly endedAt?: number
  readonly fetchedAt?: number
  readonly lastSeenAt?: number
}

function latestTimestamp(rows: readonly TimestampedRow[]): number {
  let latest = 0
  for (const row of rows) {
    latest = Math.max(latest, row.endedAt ?? 0, row.fetchedAt ?? 0, row.lastSeenAt ?? 0)
  }
  return latest
}

export type BuildErrorCode = 'export_failed' | 'next_build_failed'

export interface BuildStaticSiteOptions {

  readonly dbPath?: string

  readonly outDir?: string

  readonly childOutputToStderr?: boolean
}

interface SearchIndexEntry {
  readonly title: string
  readonly url: string
  readonly sourceId: string
  readonly summary: string
  readonly sourceName: string
  readonly category: string
  readonly fetchedAt: number

  readonly tags: readonly string[]
}

export interface SearchIndexTopic {
  readonly id: string
  readonly title: string
  readonly platformCount: number
  readonly heat: number
  readonly score: number
  readonly lastSeenAt: number

  readonly status: string

  readonly tags: readonly string[]

  readonly sources: readonly string[]
}

export interface SearchIndexPayload {
  readonly version: 1

  readonly total: number

  readonly truncated: boolean
  readonly limit: number
  readonly entries: readonly SearchIndexEntry[]

  readonly topics: readonly SearchIndexTopic[]
}

export function buildSearchIndexPayload(
  database: HotlensDatabase,
  limit: number = STATIC_SEARCH_LIMIT,
): SearchIndexPayload {
  const entries = exportSearchIndex(database, limit)
  const row = database.sqlite.prepare('SELECT COUNT(*) AS c FROM items').get() as { c: number }

  const topicTags = new Map(listCollectionTopics(database, limit).map((topic) => [topic.id, topic.tags] as const))
  const topics: SearchIndexTopic[] = listBoardTopics(database, {
    limit,
    status: 'any',
  }).map((topic) => ({
    id: topic.id,
    title: topic.canonicalTitle,
    platformCount: topic.platformCount,
    heat: topic.heat,
    score: topic.score,
    lastSeenAt: topic.lastSeenAt,
    status: topic.status,
    tags: topicTags.get(topic.id) ?? [],
    sources: [...new Set(topic.members.map((member) => member.sourceId))],
  }))

  return {
    version: 1,
    total: row.c,
    truncated: row.c > entries.length,
    limit,
    entries,
    topics,
  }
}

export function exportSearchIndex(
  database: HotlensDatabase,
  limit: number = STATIC_SEARCH_LIMIT,
): SearchIndexEntry[] {

  const rows = database.sqlite
    .prepare(
      `SELECT i.title, i.url, i.source_id, i.summary, i.fetched_at, i.tags,
              s.name AS source_name, s.category AS category
       FROM items i LEFT JOIN sources s ON s.id = i.source_id
       ORDER BY i.fetched_at DESC LIMIT ?`,
    )
    .all(limit) as {
    title: string
    url: string
    source_id: string
    summary: string | null
    fetched_at: number
    source_name: string | null
    category: string | null
    tags: string | null
  }[]

  return rows.map((row) => ({
    title: row.title,
    url: row.url,
    sourceId: row.source_id,
    sourceName: row.source_name ?? row.source_id,
    category: row.category ?? 'general',
    summary: row.summary ?? '',
    fetchedAt: row.fetched_at,
    tags: parseStringArray(row.tags),
  }))
}

const TOPICS_DIR_RELATIVE = 'packages/web/public/data/topics'

export const TOPIC_PAGE_SIZE = 50

const ITEMS_DIR_RELATIVE = 'packages/web/public/data/items'

export const ITEM_PAGE_SIZE = 200

const DIGESTS_DIR_RELATIVE = 'packages/web/public/data/digests'

export const DIGEST_PAGE_SIZE = 20

export interface DigestExport {
  readonly id: number
  readonly window: string
  readonly startedAt: number
  readonly endedAt: number
  readonly topicCount: number
  readonly pushedTo: string | null
  readonly markdown: string
}

export function exportDigestPages(database: HotlensDatabase): DigestExport[][] {
  const pages: DigestExport[][] = []
  for (let offset = 0; ; offset += DIGEST_PAGE_SIZE) {
    const batch = listDigests(database, DIGEST_PAGE_SIZE, offset)
    if (batch.length === 0) break
    pages.push(
      batch.map((row) => ({
        id: row.id,
        window: row.window,
        startedAt: row.startedAt,
        endedAt: row.endedAt,
        topicCount: countStringArray(row.topicIds),
        pushedTo: row.pushedTo,
        markdown: row.markdown,
      })),
    )
    if (batch.length < DIGEST_PAGE_SIZE) break
  }
  return pages
}

export function writeDigestsJson(
  database: HotlensDatabase,
  workspaceRoot: string,
): { total: number; pageCount: number } {
  const pages = exportDigestPages(database)
  const targetDir = join(workspaceRoot, DIGESTS_DIR_RELATIVE)
  mkdirSync(targetDir, { recursive: true })

  for (const name of readdirSync(targetDir)) {
    if (name.endsWith('.json')) {
      rmSync(join(targetDir, name), { force: true })
    }
  }

  const total = pages.reduce((sum, page) => sum + page.length, 0)

  const pageCount = Math.max(1, Math.ceil(total / DIGEST_PAGE_SIZE))
  const pageRows = pages.length > 0 ? pages : [[]]
  for (let index = 0; index < pageCount; index += 1) {
    const rows = pageRows[index] ?? []
    writeFileSync(
      join(targetDir, 'page-' + String(index + 1) + '.json'),
      JSON.stringify(rows, null, 2),
      'utf8',
    )
  }
  writeFileSync(
    join(targetDir, 'index.json'),
    JSON.stringify(
      {
        generatedAt: latestTimestamp(pages.flat()),
        total,
        pageSize: DIGEST_PAGE_SIZE,
        pageCount,
      },
      null,
      2,
    ),
    'utf8',
  )

  return { total, pageCount }
}

export interface ItemExport {
  readonly id: string
  readonly sourceId: string
  readonly sourceName: string
  readonly title: string
  readonly url: string
  readonly summary: string | null
  readonly tags: readonly string[]
  readonly topicId: string | null
  readonly publishedAt: number | null
  readonly fetchedAt: number
}

export function exportItemPages(database: HotlensDatabase): ItemExport[][] {
  const pages: ItemExport[][] = []
  for (let offset = 0; ; offset += ITEM_PAGE_SIZE) {
    const batch = listStreamItems(database, { limit: ITEM_PAGE_SIZE, offset })
    if (batch.length === 0) break
    pages.push(
      batch.map((item) => ({
        id: item.id,
        sourceId: item.sourceId,
        sourceName: item.sourceName,
        title: item.title,
        url: item.url,
        summary: item.summary,
        tags: item.tags,
        topicId: item.topicId,
        publishedAt: item.publishedAt,
        fetchedAt: item.fetchedAt,
      })),
    )
    if (batch.length < ITEM_PAGE_SIZE) break
  }
  return pages
}

export function writeItemsJson(
  database: HotlensDatabase,
  workspaceRoot: string,
): { total: number; pageCount: number } {
  const pages = exportItemPages(database)
  const targetDir = join(workspaceRoot, ITEMS_DIR_RELATIVE)

  mkdirSync(targetDir, { recursive: true })

  for (const name of readdirSync(targetDir)) {
    if (name.endsWith('.json')) {
      rmSync(join(targetDir, name), { force: true })
    }
  }

  const total = pages.reduce((sum, page) => sum + page.length, 0)

  const pageCount = Math.max(1, Math.ceil(total / ITEM_PAGE_SIZE))
  const pageRows = pages.length > 0 ? pages : [[]]
  for (let index = 0; index < pageCount; index += 1) {
    const rows = pageRows[index] ?? []
    writeFileSync(
      join(targetDir, 'page-' + String(index + 1) + '.json'),
      JSON.stringify(rows, null, 2),
      'utf8',
    )
  }

  writeFileSync(
    join(targetDir, 'index.json'),
    JSON.stringify(
      {
        generatedAt: latestTimestamp(pages.flat()),
        total,
        pageSize: ITEM_PAGE_SIZE,
        pageCount,
      },
      null,
      2,
    ),
    'utf8',
  )

  return { total, pageCount }
}

export interface TopicExport {
  readonly id: string
  readonly title: string
  readonly url: string
  readonly heat: number
  readonly score: number
  readonly platformCount: number
  readonly firstSeenAt: number
  readonly lastSeenAt: number

  readonly platforms: readonly string[]
}

export function exportTopicPages(
  database: HotlensDatabase,
  limit: number = STATIC_TOPIC_LIMIT,
): TopicExport[][] {

  const topics = listBoardTopics(database, { limit, status: 'any' })

  const entries: TopicExport[] = topics.map((topic) => ({
    id: topic.id,
    title: topic.canonicalTitle,
    url: topic.canonicalUrl,
    heat: topic.heat,
    score: topic.score,
    platformCount: topic.platformCount,
    firstSeenAt: topic.firstSeenAt,
    lastSeenAt: topic.lastSeenAt,
    platforms: [...new Set(topic.members.map((member) => member.sourceId))],
  }))

  const pages: TopicExport[][] = []
  for (let index = 0; index < entries.length; index += TOPIC_PAGE_SIZE) {
    pages.push(entries.slice(index, index + TOPIC_PAGE_SIZE))
  }
  return pages
}

export function writeTopicsJson(
  database: HotlensDatabase,
  workspaceRoot: string,
): { total: number; pageCount: number } {
  const pages = exportTopicPages(database)
  const targetDir = join(workspaceRoot, TOPICS_DIR_RELATIVE)

  mkdirSync(targetDir, { recursive: true })

  for (const name of readdirSync(targetDir)) {
    if (name.endsWith('.json')) {
      rmSync(join(targetDir, name), { force: true })
    }
  }

  const total = pages.reduce((sum, page) => sum + page.length, 0)

  const pageCount = Math.max(1, Math.ceil(total / TOPIC_PAGE_SIZE))
  const pageRows = pages.length > 0 ? pages : [[]]

  for (let index = 0; index < pageCount; index += 1) {
    const rows = pageRows[index] ?? []
    writeFileSync(join(targetDir, 'page-' + String(index + 1) + '.json'), JSON.stringify(rows, null, 2), 'utf8')
  }

  writeFileSync(
    join(targetDir, 'index.json'),
    JSON.stringify(
      {
        generatedAt: latestTimestamp(pages.flat()),
        total,
        pageSize: TOPIC_PAGE_SIZE,
        pageCount,
      },
      null,
      2,
    ),
    'utf8',
  )

  return { total, pageCount }
}

export function writeSearchIndex(database: HotlensDatabase, workspaceRoot: string): number {
  const payload = buildSearchIndexPayload(database)
  const target = join(workspaceRoot, SEARCH_INDEX_RELATIVE)

  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, JSON.stringify(payload), 'utf8')
  return payload.entries.length
}
export function buildStaticSite(
  options: BuildStaticSiteOptions = {},
): Result<
  {
    readonly outDir: string
    readonly topics: number
    readonly searchEntries: number

    readonly topicPages: number

  readonly itemPages: number

  readonly items: number

  readonly digestPages: number
  },
  BuildErrorCode
> {
  const here = dirname(fileURLToPath(import.meta.url))
  const root = findWorkspaceRoot(here)
  const dbPath = resolveDatabasePath(options.dbPath ?? process.env.HOTLENS_DB)

  const requested = options.outDir ?? 'dist'
  const outDir = requested.startsWith('/') || /^[A-Za-z]:[\\/]/.test(requested)
    ? requested
    : join(root, requested)

  const database = createDatabase(dbPath)
  try {
    const searchEntries = writeSearchIndex(database, root)
    const topicPages = writeTopicsJson(database, root)
    const itemPages = writeItemsJson(database, root)
    const digestPages = writeDigestsJson(database, root)
    const topics = database.sqlite.prepare('SELECT COUNT(*) AS c FROM topics').get() as {
      c: number
    }

    const built = runNextBuild(join(root, 'packages', 'web'), options.childOutputToStderr === true, dbPath)
    if (!built.ok) {
      return built
    }

    rmSync(outDir, { recursive: true, force: true })
    mkdirSync(dirname(outDir), { recursive: true })
    cpSync(join(root, 'packages', 'web', NEXT_OUT_DIR), outDir, { recursive: true })

    const contentAt = (
      database.sqlite.prepare('SELECT COALESCE(MAX(fetched_at), 0) AS t FROM items').get() as { t: number }
    ).t
    writeFileSync(
      join(outDir, 'build-status.json'),
      JSON.stringify({
        status: 'ok',
        contentAt,
        topics: topics.c,
        items: itemPages.total,
        searchEntries,
        digestPages: digestPages.pageCount,
      }),
      'utf8',
    )

    return ok({
      outDir,
      topics: topics.c,
      searchEntries,
      topicPages: topicPages.pageCount,
      itemPages: itemPages.pageCount,
      items: itemPages.total,
      digestPages: digestPages.pageCount,
    })
  } catch (error) {
    return err('export_failed', error instanceof Error ? error.message : String(error))
  } finally {
    database.close()
  }
}

function runNextBuild(
  webDir: string,
  toStderr: boolean,

  dbPath: string,
): Result<true, 'next_build_failed'> {
  try {
    execSync('pnpm build', {
      cwd: webDir,

      stdio: toStderr ? ['ignore', 2, 2] : 'inherit',
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', HOTLENS_DB: dbPath },
    })
    return ok(true)
  } catch (error) {
    return err('next_build_failed', error instanceof Error ? error.message : String(error))
  }
}
