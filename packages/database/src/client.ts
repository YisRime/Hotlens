import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

import { err, ok, type Result } from '@hotlens/util'

import { SCHEMA_DDL, SCHEMA_TABLES, sources, type NewSource } from './schema'

export const DEFAULT_DB_RELATIVE_PATH = 'data/hotlens.db'

export function findWorkspaceRoot(start: string): string {
  let current = start
  for (let depth = 0; depth < 10; depth += 1) {
    if (existsSync(join(current, 'pnpm-workspace.yaml'))) return current
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return process.cwd()
}

export function resolveDatabasePath(input?: string): string {
  const requested = input
  if (requested === undefined || requested === '') {
    return defaultDatabasePath(process.cwd())
  }
  if (requested.startsWith('/') || /^[A-Za-z]:[\\/]/.test(requested)) {
    return requested
  }
  return join(findWorkspaceRoot(process.cwd()), requested)
}

export function resolveDbArgument(
  pathArgument: string | undefined,
  envPath: string | undefined,
  fallback: string,
): string {
  if (pathArgument !== undefined && pathArgument !== '') return pathArgument
  if (envPath === undefined || envPath === '') return fallback
  return resolveDatabasePath(envPath)
}

export function defaultDatabasePath(here: string): string {
  return resolve(join(findWorkspaceRoot(here), DEFAULT_DB_RELATIVE_PATH))
}

export type HotlensDb = BetterSQLite3Database<typeof SCHEMA_TABLES>

export interface HotlensDatabase {
  readonly db: HotlensDb
  readonly sqlite: Database.Database

  close(): void
}

export function createDatabase(path: string): HotlensDatabase {
  const directory = dirname(path)
  if (directory !== '' && directory !== '.') {
    mkdirSync(directory, { recursive: true })
  }

  const sqlite = new Database(path)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')

  const hadFts = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'items_fts'")
    .get()
  sqlite.exec(SCHEMA_DDL)
  const items = sqlite.prepare('SELECT COUNT(*) AS count FROM items').get() as { count: number }
  if (items.count > 0) {

    const indexed =
      hadFts === undefined
        ? 0
        : (sqlite.prepare('SELECT COUNT(*) AS count FROM items_fts_docsize').get() as { count: number })
            .count
    if (indexed !== items.count) sqlite.exec("INSERT INTO items_fts(items_fts) VALUES('rebuild')")
  }
  ensureColumns(sqlite)

  return {
    db: drizzle(sqlite, { schema: SCHEMA_TABLES }),
    sqlite,
    close: () => {
      sqlite.close()
    },
  }
}

const ADDED_COLUMNS: readonly { table: string; column: string; definition: string }[] = [
  { table: 'items', column: 'tags', definition: 'TEXT' },
  { table: 'items', column: 'attachments', definition: 'TEXT' },
  { table: 'topics', column: 'score_breakdown', definition: 'TEXT' },
  { table: 'run_sources', column: 'error_code', definition: 'TEXT' },
]

function ensureColumns(sqlite: Database.Database): void {
  for (const entry of ADDED_COLUMNS) {
    const columns = sqlite.prepare('PRAGMA table_info(' + entry.table + ')').all() as {
      name: string
    }[]
    if (columns.length === 0) continue
    if (columns.some((column) => column.name === entry.column)) continue
    sqlite.exec('ALTER TABLE ' + entry.table + ' ADD COLUMN ' + entry.column + ' ' + entry.definition)
  }
}

export const DEFAULT_SOURCES: readonly NewSource[] = [
  {
    id: 'hackernews-top',
    name: 'Hacker News 首页',
    kind: 'api',
    url: 'https://hacker-news.firebaseio.com/v0',
    category: 'tech',
    weight: 1.2,
    intervalMin: 30,
    config: JSON.stringify({ item_limit: 30 }),
  },
  {
    id: 'lobsters-hottest',
    name: 'Lobsters 最热',
    kind: 'api',
    url: 'https://lobste.rs/hottest.json',
    category: 'tech',
    weight: 1,
    intervalMin: 30,

    config: JSON.stringify({ timeout_ms: 4000, retry_timeout: true }),
  },
  {
    id: 'github-trending',
    name: 'GitHub Trending',
    kind: 'hotlist',
    url: 'https://github.com/trending',
    category: 'oss',
    weight: 1.1,
    intervalMin: 120,

    config: JSON.stringify({ timeout_ms: 45000 }),
  },

  { id: 'v2ex-latest', name: 'V2EX 最新主题', kind: 'api', url: 'https://www.v2ex.com/api/topics/latest.json', category: 'community', weight: 0.9, intervalMin: 30, enabled: false },
  { id: 'sspai-feed', name: '少数派', kind: 'rss', url: 'https://sspai.com/feed', category: 'tech', weight: 1, intervalMin: 60 },
  { id: 'ruanyf-weekly', name: '阮一峰网络日志', kind: 'rss', url: 'https://www.ruanyifeng.com/blog/atom.xml', category: 'tech', weight: 1, intervalMin: 360 },
  { id: 'solidot-feed', name: 'Solidot 奇客', kind: 'rss', url: 'https://www.solidot.org/index.rss', category: 'tech', weight: 0.9, intervalMin: 60 },
  { id: 'ithome-feed', name: 'IT之家', kind: 'rss', url: 'https://www.ithome.com/rss/', category: 'tech', weight: 0.8, intervalMin: 60 },
  { id: 'producthunt-feed', name: 'Product Hunt', kind: 'rss', url: 'https://www.producthunt.com/feed', category: 'product', weight: 1, intervalMin: 120 },
  { id: 'kr36-feed', name: '36 氪', kind: 'rss', url: 'https://www.36kr.com/feed', category: 'business', weight: 0.8, intervalMin: 120 },

  { id: 'reddit-programming', name: 'Reddit r/programming', kind: 'api', url: 'https://www.reddit.com/r/programming/hot.json', category: 'tech', weight: 0.9, intervalMin: 60, enabled: false },
  { id: 'baidu-hot', name: '百度热搜', kind: 'hotlist', url: 'https://top.baidu.com/board?tab=realtime', category: 'general', weight: 0.7, intervalMin: 30 },

  {
    id: 'arxiv-cs-ai',
    name: 'arXiv cs.AI 最新论文',
    kind: 'rss',
    url: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=20',
    category: 'paper',
    weight: 0.9,
    intervalMin: 180,
    config: JSON.stringify({}),
  },
  {
    id: 'nvd-cve',
    name: 'NVD 新增漏洞',
    kind: 'api',
    url: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
    category: 'security',
    weight: 1.1,
    intervalMin: 360,
    config: JSON.stringify({ lookback_days: 7, limit: 30 }),
  },

  { id: 'infoq-cn-feed', name: 'InfoQ 中文', kind: 'rss', url: 'https://www.infoq.cn/feed', category: 'tech', weight: 1, intervalMin: 120 },
  { id: 'oschina-news-feed', name: '开源中国资讯', kind: 'rss', url: 'https://www.oschina.net/news/rss', category: 'oss', weight: 0.9, intervalMin: 60 },
  { id: 'devto-feed', name: 'Dev.to', kind: 'rss', url: 'https://dev.to/feed', category: 'tech', weight: 0.9, intervalMin: 120 },
  { id: 'techcrunch-feed', name: 'TechCrunch', kind: 'rss', url: 'https://techcrunch.com/feed/', category: 'business', weight: 1, intervalMin: 120 },
  {
    id: 'github-releases',
    name: 'GitHub 版本发布',
    kind: 'api',
    url: 'https://api.github.com',
    category: 'release',
    weight: 0.9,
    intervalMin: 360,
    config: JSON.stringify({
      repos: ['vercel/next.js', 'nodejs/node', 'microsoft/vscode'],
      api_base: 'https://api.github.com',
    }),
  },

  { id: 'ifanr-feed', name: '爱范儿', kind: 'rss', url: 'https://www.ifanr.com/feed', category: 'tech', weight: 0.9, intervalMin: 90, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'qbitai-feed', name: '量子位', kind: 'rss', url: 'https://www.qbitai.com/feed', category: 'tech', weight: 0.9, intervalMin: 90 },
  { id: 'geekpark-feed', name: '极客公园', kind: 'rss', url: 'https://www.geekpark.net/rss', category: 'tech', weight: 0.9, intervalMin: 90 },
  { id: 'leiphone-feed', name: '雷峰网', kind: 'rss', url: 'https://www.leiphone.com/feed', category: 'tech', weight: 0.9, intervalMin: 90, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'xueqiu-hot', name: '雪球热帖', kind: 'rss', url: 'https://xueqiu.com/hots/topic/rss', category: 'business', weight: 0.8, intervalMin: 120, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'github-blog', name: 'GitHub Blog', kind: 'rss', url: 'https://github.blog/feed/', category: 'oss', weight: 1, intervalMin: 360, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'rust-blog', name: 'Rust 官方博客', kind: 'rss', url: 'https://blog.rust-lang.org/feed.xml', category: 'oss', weight: 1, intervalMin: 360 },
  { id: 'kubernetes-blog', name: 'Kubernetes 博客', kind: 'rss', url: 'https://kubernetes.io/feed.xml', category: 'oss', weight: 0.9, intervalMin: 360, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'phoronix', name: 'Phoronix', kind: 'rss', url: 'https://www.phoronix.com/rss.php', category: 'tech', weight: 0.9, intervalMin: 120 },
  { id: 'lwn-headlines', name: 'LWN 头条', kind: 'rss', url: 'https://lwn.net/headlines/rss', category: 'oss', weight: 1, intervalMin: 120 },
  { id: 'theverge', name: 'The Verge', kind: 'rss', url: 'https://www.theverge.com/rss/index.xml', category: 'tech', weight: 1, intervalMin: 120, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'arstechnica', name: 'Ars Technica', kind: 'rss', url: 'https://arstechnica.com/feed/', category: 'tech', weight: 1, intervalMin: 120 },
  { id: 'thehackernews', name: 'The Hacker News', kind: 'rss', url: 'https://feeds.feedburner.com/TheHackersNews', category: 'security', weight: 1, intervalMin: 60 },
  { id: 'krebs', name: 'Krebs on Security', kind: 'rss', url: 'https://krebsonsecurity.com/feed/', category: 'security', weight: 0.9, intervalMin: 120, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'phys-org', name: 'Phys.org', kind: 'rss', url: 'https://phys.org/rss-feed/', category: 'paper', weight: 0.9, intervalMin: 180 },

  { id: 'nodejs-blog', name: 'Node.js 博客', kind: 'rss', url: 'https://nodejs.org/en/feed/blog.xml', category: 'oss', weight: 1, intervalMin: 360, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'stackoverflow-blog', name: 'Stack Overflow 博客', kind: 'rss', url: 'https://stackoverflow.blog/feed/', category: 'oss', weight: 0.9, intervalMin: 360 },
  { id: 'vercel-blog', name: 'Vercel 博客', kind: 'rss', url: 'https://vercel.com/atom', category: 'oss', weight: 0.9, intervalMin: 360, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'cloudflare-blog', name: 'Cloudflare 博客', kind: 'rss', url: 'https://blog.cloudflare.com/rss/', category: 'security', weight: 0.9, intervalMin: 180, config: JSON.stringify({ timeout_ms: 45000 }) },
  { id: 'schneier', name: 'Schneier on Security', kind: 'rss', url: 'https://www.schneier.com/feed/atom/', category: 'security', weight: 0.9, intervalMin: 180 },
  { id: 'wired', name: 'WIRED', kind: 'rss', url: 'https://www.wired.com/feed/rss', category: 'tech', weight: 1, intervalMin: 120, config: JSON.stringify({ timeout_ms: 45000 }) },

  { id: 'thepaper-hot', name: '澎湃新闻热榜', kind: 'api', url: 'https://cache.thepaper.cn/contentapi/wwwIndex/rightSidebar', category: 'general', weight: 1, intervalMin: 30 },
  { id: 'wallstreetcn-live', name: '华尔街见闻快讯', kind: 'api', url: 'https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=20', category: 'business', weight: 1, intervalMin: 30 },
  { id: 'netease-news', name: '网易新闻热榜', kind: 'api', url: 'https://m.163.com/fe/api/hot/news/flow', category: 'general', weight: 0.9, intervalMin: 30 },
  { id: 'sina-hot', name: '新浪热搜', kind: 'api', url: 'https://newsapp.sina.cn/api/hotlist?newsId=HB-1-snhs%2Ftop_news_list-all', category: 'general', weight: 0.9, intervalMin: 30 },
  { id: 'ifanr-buzz', name: '爱范儿快讯', kind: 'api', url: 'https://sso.ifanr.com/api/v5/wp/buzz/?limit=20&offset=0', category: 'tech', weight: 0.9, intervalMin: 60 },
  { id: 'cankaoxiaoxi', name: '参考消息', kind: 'api', url: 'https://china.cankaoxiaoxi.com/json/channel/zhongguo/list.json', category: 'general', weight: 1, intervalMin: 30 },
  { id: 'juejin-hot', name: '掘金热榜', kind: 'api', url: 'https://api.juejin.cn/content_api/v1/content/article_rank?category_id=1&type=hot&spider=0', category: 'tech', weight: 1, intervalMin: 30 },
  { id: 'toutiao-hot', name: '今日头条热榜', kind: 'api', url: 'https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc', category: 'general', weight: 1, intervalMin: 30 },
  { id: 'juejin-feed', name: '掘金 RSS', kind: 'rss', url: 'https://juejin.cn/rss', category: 'tech', weight: 0.9, intervalMin: 120 },
  { id: '52pojie-feed', name: '吾爱破解热帖', kind: 'rss', url: 'https://www.52pojie.cn/forum.php?mod=guide&view=hot&rss=1', category: 'tech', weight: 0.8, intervalMin: 120 },
  { id: 'chongbuluo-feed', name: '虫部落新帖', kind: 'rss', url: 'https://www.chongbuluo.com/forum.php?mod=rss&view=newthread', category: 'community', weight: 0.7, intervalMin: 120 },
  { id: 'freebuf-feed', name: 'FreeBuf 安全资讯', kind: 'rss', url: 'https://www.freebuf.com/feed', category: 'security', weight: 0.9, intervalMin: 120 },
  { id: 'techmeme-feed', name: 'Techmeme', kind: 'rss', url: 'https://techmeme.com/feed.xml', category: 'tech', weight: 1, intervalMin: 60 },
  { id: 'aihot-feed', name: 'AIHot', kind: 'rss', url: 'https://aihot.news/feed/all.xml?aihot_actor=8d0ffb92-7f76-45e4-9d1b-8341f0eabf6c', category: 'tech', weight: 0.9, intervalMin: 60 },
  { id: 'douban-group', name: '豆瓣小组精选', kind: 'hotlist', url: 'https://www.douban.com/group/explore', category: 'community', weight: 0.8, intervalMin: 180 },
  { id: 'douban-movie', name: '豆瓣电影口碑榜', kind: 'hotlist', url: 'https://movie.douban.com/chart', category: 'general', weight: 0.8, intervalMin: 360 },
  { id: 'jianshu', name: '简书首页', kind: 'hotlist', url: 'https://www.jianshu.com/', category: 'general', weight: 0.7, intervalMin: 360 },
  { id: 'gelonghui', name: '格隆汇资讯', kind: 'hotlist', url: 'https://www.gelonghui.com/news/', category: 'business', weight: 0.9, intervalMin: 120 },

  { id: 'weibo-hot', name: '微博热搜（60s 聚合）', kind: 'api', url: 'https://60s.viki.moe', category: 'general', weight: 1, intervalMin: 30 },
  { id: 'zhihu-hot', name: '知乎热榜（60s 聚合）', kind: 'api', url: 'https://60s.viki.moe', category: 'general', weight: 1, intervalMin: 30 },

  { id: 'tmtpost-feed', name: '钛媒体', kind: 'rss', url: 'https://www.tmtpost.com/rss.xml', category: 'business', weight: 0.9, intervalMin: 60 },
  { id: 'mydrivers-feed', name: '快科技', kind: 'rss', url: 'https://rss.mydrivers.com/rss.aspx?Tid=1', category: 'tech', weight: 0.8, intervalMin: 60 },
  { id: 'yystv-feed', name: '游研社', kind: 'rss', url: 'https://www.yystv.cn/rss/feed', category: 'general', weight: 0.8, intervalMin: 120 },
  { id: 'gcores-feed', name: '机核', kind: 'rss', url: 'https://www.gcores.com/rss', category: 'general', weight: 0.8, intervalMin: 120 },
  { id: 'chuapp-feed', name: '触乐', kind: 'rss', url: 'https://www.chuapp.com/feed', category: 'general', weight: 0.8, intervalMin: 120 },
  { id: 'cnblogs-feed', name: '博客园', kind: 'rss', url: 'https://feed.cnblogs.com/blog/sitehome/rss', category: 'oss', weight: 0.8, intervalMin: 120 },
  { id: 'segmentfault-feed', name: 'SegmentFault', kind: 'rss', url: 'https://segmentfault.com/feeds', category: 'tech', weight: 0.8, intervalMin: 120 },
  { id: 'mit-tr-feed', name: 'MIT Technology Review', kind: 'rss', url: 'https://www.technologyreview.com/feed/', category: 'tech', weight: 0.9, intervalMin: 120 },
  { id: 'nature-feed', name: 'Nature', kind: 'rss', url: 'https://www.nature.com/nature.rss', category: 'paper', weight: 0.9, intervalMin: 180 },
  { id: 'the-decoder-feed', name: 'The Decoder', kind: 'rss', url: 'https://the-decoder.com/feed/', category: 'tech', weight: 0.8, intervalMin: 120 },

  { id: 'sciencedaily-feed', name: 'ScienceDaily', kind: 'rss', url: 'https://www.sciencedaily.com/rss/top/science.xml', category: 'paper', weight: 0.8, intervalMin: 180 },
  { id: 'nasa-feed', name: 'NASA', kind: 'rss', url: 'https://www.nasa.gov/feed/', category: 'tech', weight: 0.8, intervalMin: 180 },
  { id: 'spacecom-feed', name: 'Space.com', kind: 'rss', url: 'https://www.space.com/feeds/all', category: 'tech', weight: 0.8, intervalMin: 180 },
  { id: 'thenewstack-feed', name: 'The New Stack', kind: 'rss', url: 'https://thenewstack.io/feed/', category: 'oss', weight: 0.8, intervalMin: 120 },
  { id: 'css-tricks-feed', name: 'CSS-Tricks', kind: 'rss', url: 'https://css-tricks.com/feed/', category: 'tech', weight: 0.8, intervalMin: 180 },
  { id: 'aws-feed', name: 'AWS 官方博客', kind: 'rss', url: 'https://aws.amazon.com/blogs/aws/feed/', category: 'oss', weight: 0.8, intervalMin: 180 },
  { id: 'deepmind-feed', name: 'Google DeepMind', kind: 'rss', url: 'https://deepmind.google/blog/rss.xml', category: 'tech', weight: 0.9, intervalMin: 180 },
  { id: 'darkreading-feed', name: 'Dark Reading', kind: 'rss', url: 'https://www.darkreading.com/rss.xml', category: 'security', weight: 0.9, intervalMin: 120 },
  { id: '9to5mac-feed', name: '9to5Mac', kind: 'rss', url: 'https://9to5mac.com/feed/', category: 'tech', weight: 0.8, intervalMin: 120 },
  { id: 'gsmarena-feed', name: 'GSMArena', kind: 'rss', url: 'https://www.gsmarena.com/rss-news-reviews.php3', category: 'tech', weight: 0.8, intervalMin: 180 },
]

export function seedSources(database: HotlensDatabase): Result<number, 'seed_failed'> {
  try {
    const inserted = database.db
      .insert(sources)
      .values([...DEFAULT_SOURCES])
      .onConflictDoNothing()
      .returning({ id: sources.id })
      .all()

    return ok(inserted.length)
  } catch (error) {
    return err('seed_failed', error instanceof Error ? error.message : String(error))
  }
}
