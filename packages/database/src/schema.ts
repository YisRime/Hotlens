import { desc, sql } from 'drizzle-orm'
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

const UNIX_EPOCH = sql.raw('(unixepoch())')

export const sources = sqliteTable('sources', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  url: text('url').notNull(),
  config: text('config').notNull().default('{}'),
  category: text('category').notNull().default('general'),
  weight: real('weight').notNull().default(1),
  intervalMin: integer('interval_min').notNull().default(30),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull().default(UNIX_EPOCH),
})

export type NewSource = typeof sources.$inferInsert

export type NewRun = typeof runs.$inferInsert
export type NewRunSource = typeof runSources.$inferInsert

export const runs = sqliteTable('runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  trigger: text('trigger').notNull(),
  startedAt: integer('started_at').notNull(),
  finishedAt: integer('finished_at'),
  status: text('status').notNull(),
  itemCount: integer('item_count').notNull().default(0),
  topicCount: integer('topic_count').notNull().default(0),
})

export const runSources = sqliteTable(
  'run_sources',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    runId: integer('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    itemCount: integer('item_count').notNull().default(0),
    ms: integer('ms'),
    message: text('message'),

    errorCode: text('error_code'),
    fetchedAt: integer('fetched_at').notNull(),
  },
  (table) => [index('idx_run_sources_source_time').on(table.sourceId, desc(table.fetchedAt))],
)

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    title: text('title').notNull(),
    url: text('url').notNull(),
    urlRaw: text('url_raw'),
    summary: text('summary'),
    publishedAt: integer('published_at'),
    fetchedAt: integer('fetched_at').notNull(),
    metrics: text('metrics'),
    fingerprint: text('fingerprint').notNull(),

    tags: text('tags'),

    attachments: text('attachments'),
    topicId: text('topic_id'),
  },
  (table) => [
    uniqueIndex('uq_items_source_external').on(table.sourceId, table.externalId),
    index('idx_items_fetched').on(desc(table.fetchedAt)),
    index('idx_items_topic').on(table.topicId),
  ],
)

export const topics = sqliteTable(
  'topics',
  {
    id: text('id').primaryKey(),
    canonicalTitle: text('canonical_title').notNull(),
    canonicalUrl: text('canonical_url').notNull(),
    firstSeenAt: integer('first_seen_at').notNull(),
    lastSeenAt: integer('last_seen_at').notNull(),
    heat: real('heat').notNull().default(0),
    platformCount: integer('platform_count').notNull().default(1),
    score: real('score').notNull().default(0),

    scoreBreakdown: text('score_breakdown'),
    status: text('status').notNull().default('active'),
  },
  (table) => [index('idx_topics_score').on(desc(table.score), desc(table.lastSeenAt))],
)

export const topicItems = sqliteTable(
  'topic_items',
  {
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
  },
  (table) => [uniqueIndex('pk_topic_items').on(table.topicId, table.itemId)],
)

export const topicMetrics = sqliteTable(
  'topic_metrics',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    at: integer('at').notNull(),
    heat: real('heat').notNull(),
    platforms: integer('platforms').notNull(),
  },
  (table) => [index('idx_topic_metrics_topic_time').on(table.topicId, desc(table.at))],
)

export const filters = sqliteTable('filters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind').notNull(),
  term: text('term').notNull(),
  weight: real('weight').notNull().default(1),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull().default(UNIX_EPOCH),
})

export const sourceCandidates = sqliteTable(
  'source_candidates',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    siteUrl: text('site_url').notNull(),
    feedUrl: text('feed_url').notNull().unique(),
    title: text('title').notNull(),
    kind: text('kind').notNull().default('rss'),
    score: integer('score').notNull().default(0),
    status: text('status').notNull().default('candidate'),
    reasons: text('reasons').notNull().default('[]'),
    discoveredAt: integer('discovered_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_source_candidates_status').on(table.status, desc(table.score))],
)

export const sourceAudit = sqliteTable('source_audit', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sourceId: text('source_id'),
  feedUrl: text('feed_url').notNull(),
  action: text('action').notNull(),
  reason: text('reason').notNull(),
  at: integer('at').notNull(),
})

export const deliveries = sqliteTable('deliveries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  digestId: integer('digest_id').notNull(),
  channel: text('channel').notNull(),
  url: text('url').notNull(),
  status: text('status').notNull(),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  at: integer('at').notNull(),
})

export const digests = sqliteTable('digests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  window: text('window').notNull(),
  startedAt: integer('started_at').notNull(),
  endedAt: integer('ended_at').notNull(),
  markdown: text('markdown').notNull(),
  topicIds: text('topic_ids').notNull(),
  pushedTo: text('pushed_to'),
  createdAt: integer('created_at').notNull().default(UNIX_EPOCH),
})

export const SCHEMA_TABLES = {
  sources,
  runs,
  runSources,
  items,
  topics,
  topicItems,
  topicMetrics,
  filters,
  digests,
  deliveries,
  sourceCandidates,
  sourceAudit,
} as const

export const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS sources (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL,
  url           TEXT NOT NULL,
  config        TEXT NOT NULL DEFAULT '{}',
  category      TEXT NOT NULL DEFAULT 'general',
  weight        REAL NOT NULL DEFAULT 1.0,
  interval_min  INTEGER NOT NULL DEFAULT 30,
  enabled       INTEGER NOT NULL DEFAULT 1,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger      TEXT NOT NULL,
  started_at   INTEGER NOT NULL,
  finished_at  INTEGER,
  status       TEXT NOT NULL,
  item_count   INTEGER NOT NULL DEFAULT 0,
  topic_count  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS run_sources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id      INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  source_id   TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  -- 曾经有过 http_status 列，但从未被写入：状态码一直嵌在 message 里
  -- （"HTTP 503 Service Unavailable: <url>"），doctor 直接显示 message 即可。
  -- 留着这一列只会让人以为它有用。
  item_count  INTEGER NOT NULL DEFAULT 0,
  ms          INTEGER,
  message     TEXT,
  -- 失败类别（timeout / rate_limit / blocked / parse_error / empty / internal …）。
  -- 2026-11 之前只有 message，分类靠猜；有了这一列，health 才能稳定区分
  -- 「429 限流」与「403 封禁」——两者的建议完全相反。
  error_code  TEXT,
  fetched_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_run_sources_source_time ON run_sources(source_id, fetched_at DESC);

CREATE TABLE IF NOT EXISTS items (
  id           TEXT PRIMARY KEY,
  source_id    TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  external_id  TEXT NOT NULL,
  title        TEXT NOT NULL,
  url          TEXT NOT NULL,
  url_raw      TEXT,
  summary      TEXT,
  published_at INTEGER,
  fetched_at   INTEGER NOT NULL,
  metrics      TEXT,
  tags         TEXT,
  attachments  TEXT,
  fingerprint  TEXT NOT NULL,
  topic_id     TEXT,
  UNIQUE(source_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_items_fetched ON items(fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_topic ON items(topic_id);

CREATE TABLE IF NOT EXISTS topics (
  id              TEXT PRIMARY KEY,
  canonical_title TEXT NOT NULL,
  canonical_url   TEXT NOT NULL,
  first_seen_at   INTEGER NOT NULL,
  last_seen_at    INTEGER NOT NULL,
  heat            REAL NOT NULL DEFAULT 0,
  platform_count  INTEGER NOT NULL DEFAULT 1,
  score           REAL NOT NULL DEFAULT 0,
  score_breakdown TEXT,
  status          TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_topics_score ON topics(score DESC, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS topic_items (
  topic_id  TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  item_id   TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  PRIMARY KEY (topic_id, item_id)
);

CREATE TABLE IF NOT EXISTS topic_metrics (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id  TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  at        INTEGER NOT NULL,
  heat      REAL NOT NULL,
  platforms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_topic_metrics_topic_time ON topic_metrics(topic_id, at DESC);

CREATE TABLE IF NOT EXISTS filters (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL,
  term       TEXT NOT NULL,
  weight     REAL NOT NULL DEFAULT 1.0,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS digests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  window     TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at   INTEGER NOT NULL,
  markdown   TEXT NOT NULL,
  topic_ids  TEXT NOT NULL,
  pushed_to  TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 自动扩源：候选（含拒绝理由）与审计（谁在何时因何启用/停用）。
-- 候选不是源：只有通过闸门并写入 sources 的才算接通。
CREATE TABLE IF NOT EXISTS source_candidates (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  site_url      TEXT NOT NULL,
  feed_url      TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'rss',
  score         INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'candidate',
  reasons       TEXT NOT NULL DEFAULT '[]',
  discovered_at INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_source_candidates_status ON source_candidates(status, score DESC);

CREATE TABLE IF NOT EXISTS deliveries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  digest_id  INTEGER NOT NULL,
  channel    TEXT NOT NULL,
  url        TEXT NOT NULL,
  status     TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  at         INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_digest_channel ON deliveries(digest_id, channel);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status, at DESC);

CREATE TABLE IF NOT EXISTS source_audit (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT,
  feed_url  TEXT NOT NULL,
  action    TEXT NOT NULL,
  reason    TEXT NOT NULL,
  at        INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_source_audit_at ON source_audit(at DESC);

-- 全文检索：只索引 title + summary，trigram 分词中文免配置
CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
  title, summary,
  content='items', content_rowid='rowid',
  tokenize='trigram'
);

-- 触发器同步：写入 items 时自动维护 items_fts
CREATE TRIGGER IF NOT EXISTS items_fts_insert AFTER INSERT ON items BEGIN
  INSERT INTO items_fts(rowid, title, summary) VALUES (new.rowid, new.title, new.summary);
END;

CREATE TRIGGER IF NOT EXISTS items_fts_delete AFTER DELETE ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, title, summary)
  VALUES ('delete', old.rowid, old.title, old.summary);
END;

CREATE TRIGGER IF NOT EXISTS items_fts_update AFTER UPDATE ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, title, summary)
  VALUES ('delete', old.rowid, old.title, old.summary);
  INSERT INTO items_fts(rowid, title, summary) VALUES (new.rowid, new.title, new.summary);
END;
`
