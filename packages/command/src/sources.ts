import { readFileSync } from 'node:fs'

import {
  findSourceAudit,
  insertSource,
  listSources,
  listSourceStats,
  recordSourceAudit,
  setSourceCandidateStatus,
  setSourceEnabled,
  type HotlensDatabase,
  type SourceStats,
  listSourceContribution,
} from '@hotlens/database'
import { renderOpml } from '@hotlens/core'
import { capabilityLabels, parseCapabilities, type SourceCapabilities } from '@hotlens/util'
import { defaultRegistry, parseOpml, validatePublicUrl } from '@hotlens/source'

export interface SourceView {
  readonly stats: SourceStats
  readonly hasAdapter: boolean
  readonly url: string

  readonly topicCount: number
  readonly capabilities: SourceCapabilities
  readonly capabilityLabels: readonly string[]
}

export function collectSources(database: HotlensDatabase): SourceView[] {
  const stats = listSourceStats(database)

  const urls = new Map<string, string>()
  const configs = new Map<string, string>()
  const rows = database.sqlite.prepare('SELECT id, url, config FROM sources').all() as {
    id: string
    url: string
    config: string | null
  }[]
  for (const row of rows) {
    urls.set(row.id, row.url)
    configs.set(row.id, row.config ?? '')
  }

  const topicCounts = new Map(
    listSourceContribution(database, Number.POSITIVE_INFINITY).map(
      (row) => [row.sourceId, row.topicCount] as const,
    ),
  )

  return stats.map((stat) => ({
    stats: stat,
    topicCount: topicCounts.get(stat.sourceId) ?? 0,
    hasAdapter: defaultRegistry.get(stat.sourceId) !== undefined,
    url: urls.get(stat.sourceId) ?? '',
    capabilities: parseCapabilities(configs.get(stat.sourceId)),
    get capabilityLabels() {
      return capabilityLabels(this.capabilities)
    },
  }))
}

function clip(text: string, width: number): string {
  return text.length <= width ? text : text.slice(0, width - 1) + '…'
}

export function printSources(database: HotlensDatabase): void {
  const views = collectSources(database)

  if (views.length === 0) {
    process.stdout.write('数据库里还没有源。先跑 pnpm seed。\n')
    return
  }

  const withAdapter = views.filter((view) => view.hasAdapter).length
  const disabled = views.filter((view) => !view.stats.enabled).length

  process.stdout.write(
    '源清单：共 ' +
      String(views.length) +
      ' 个 · 有适配器 ' +
      String(withAdapter) +
      ' · 已禁用 ' +
      String(disabled) +
      '\n\n',
  )

  const byCategory = new Map<string, SourceView[]>()
  for (const view of views) {
    const list = byCategory.get(view.stats.category) ?? []
    list.push(view)
    byCategory.set(view.stats.category, list)
  }

  for (const category of [...byCategory.keys()].sort()) {
    process.stdout.write('[' + category + ']\n')
    for (const view of byCategory.get(category) ?? []) {
      const { stats } = view
      const mark = view.hasAdapter ? '✓' : '✗'
      const state = stats.enabled ? '' : '（已禁用）'
      process.stdout.write(
        '  ' +
          mark +
          ' ' +
          clip(stats.sourceId, 20).padEnd(20) +
          ' ' +
          clip(stats.name, 18).padEnd(18) +
          ' 间隔 ' +
          String(stats.intervalMin).padStart(4) +
          'min  权重 ' +
          stats.weight.toFixed(1) +
          '  条目 ' +
          String(stats.itemCount).padStart(4) +
          '  话题 ' +
          String(view.topicCount).padStart(2) +
          state +
          '\n',
      )
      process.stdout.write('    ' + clip(view.url, 100) + '\n')
    }
  }

  const missing = views.filter((view) => !view.hasAdapter)
  if (missing.length > 0) {
    process.stdout.write(
      '\n✗ 表示还没写适配器：' +
        missing.map((view) => view.stats.sourceId).join('、') +
        '\n  这些源抓取时会被跳过（doctor 里显示 stale）。补适配器的做法见 docs/sources.md。\n',
    )
  }
}

export type SourceAction =
  | { readonly kind: 'list' }
  | { readonly kind: 'opml' }
  | { readonly kind: 'setEnabled'; readonly sourceId: string; readonly enabled: boolean }
  | { readonly kind: 'importOpml'; readonly file: string; readonly apply: boolean }
  | { readonly kind: 'rollback'; readonly sourceId: string }

export interface SourceParseError {
  readonly error: string
}

export function parseSourceAction(args: readonly string[]): SourceAction | SourceParseError {
  const [sub, id] = args.filter((argument) => !argument.startsWith('--'))

  if (sub === undefined) {
    return { kind: 'list' }
  }
  if (sub === 'opml') {
    return { kind: 'opml' }
  }
  if (sub === 'import-opml') {
    const positional = args.filter((argument) => !argument.startsWith('--'))
    const file = positional[1]?.trim()
    if (file === undefined || file === '') {
      return { error: '缺少 OPML 文件路径（用法：hotlens sources import-opml FILE [--apply]）' }
    }
    return { kind: 'importOpml', file, apply: args.includes('--apply') }
  }
  if (sub === 'rollback') {
    if (id === undefined || id.trim() === '') {
      return { error: '缺少源 id（先用 hotlens sources 查看）' }
    }
    return { kind: 'rollback', sourceId: id.trim() }
  }
  if (sub !== 'enable' && sub !== 'disable') {
    return {
      error: '未知子命令: ' + sub + '（可用 enable / disable / rollback / opml / import-opml，或直接不带参数查看清单）',
    }
  }
  if (id === undefined || id.trim() === '') {
    return { error: '缺少源 id（先用 hotlens sources 查看）' }
  }
  return { kind: 'setEnabled', sourceId: id.trim(), enabled: sub === 'enable' }
}

export function normalizedFeedUrl(value: string): string {
  try {
    const url = new URL(value)
    return url.protocol + '//' + url.host.toLowerCase() + url.pathname.replace(/\/+$/, '') + url.search
  } catch {
    return value.trim()
  }
}

export function sourceIdFor(xmlUrl: string, taken: ReadonlySet<string>): string {
  const base =
    normalizedFeedUrl(xmlUrl)
      .replace(/^https?:\/\//, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .toLowerCase() || 'feed'
  let candidate = base
  let index = 2
  while (taken.has(candidate)) {
    candidate = base + '-' + String(index)
    index += 1
  }
  return candidate
}

function importOpml(database: HotlensDatabase, file: string, apply: boolean): number {
  let xml: string
  try {
    xml = readFileSync(file, 'utf8')
  } catch {
    process.stderr.write('读不到文件: ' + file + '\n')
    return 1
  }

  const parsed = parseOpml(xml)
  if (parsed.feeds.length === 0) {
    process.stderr.write('没有可导入的订阅（需要 http(s) 的 xmlUrl）\n')
    return 1
  }

  const safeFeeds = parsed.feeds.filter((feed) => validatePublicUrl(feed.xmlUrl).ok)
  const unsafeCount = parsed.feeds.length - safeFeeds.length
  if (safeFeeds.length === 0) {
    process.stderr.write('没有可导入的订阅（全部被 URL 安全检查拒绝：私网/环回/元数据/非 http(s)）')
    process.stderr.write('\n')
    return 1
  }

  const rows = listSources(database)
  const existing = new Set(rows.map((row) => normalizedFeedUrl(row.url)))
  const fresh = safeFeeds.filter((feed) => !existing.has(normalizedFeedUrl(feed.xmlUrl)))
  const conflicts = safeFeeds.length - fresh.length

  process.stdout.write(
    'OPML：可导入 ' + String(safeFeeds.length) + ' 条，跳过 ' + String(parsed.skipped + unsafeCount) + ' 条\n',
  )
  process.stdout.write('新增 ' + String(fresh.length) + ' / 冲突（地址已存在）' + String(conflicts) + '\n')
  for (const feed of fresh.slice(0, 10)) {
    process.stdout.write('  + ' + feed.title + ' → ' + feed.xmlUrl + '\n')
  }
  if (fresh.length > 10) process.stdout.write('  …还有 ' + String(fresh.length - 10) + ' 条\n')

  if (!apply) {
    process.stdout.write('（预览；加 --apply 才会写入）\n')
    return 0
  }

  const taken = new Set(rows.map((row) => row.id))
  for (const feed of fresh) {
    const id = sourceIdFor(feed.xmlUrl, taken)
    taken.add(id)
    insertSource(database, {
      id,
      name: feed.title,
      kind: 'rss',
      url: feed.xmlUrl,
      category: feed.category ?? 'general',
      weight: 1,
      intervalMin: 60,
      enabled: true,
    })
  }
  process.stdout.write('已导入 ' + String(fresh.length) + ' 个源，下一轮抓取生效\n')
  return 0
}

export function runSourceAction(database: HotlensDatabase, action: SourceAction): number {
  if (action.kind === 'list') {
    printSources(database)
    return 0
  }

  if (action.kind === 'opml') {

    const rows = database.sqlite
      .prepare("SELECT name, url, category FROM sources WHERE kind = 'rss' AND enabled = 1 ORDER BY category, name")
      .all() as { name: string; url: string; category: string }[]

    process.stdout.write(renderOpml(rows))
    return 0
  }

  if (action.kind === 'importOpml') {
    return importOpml(database, action.file, action.apply)
  }

  if (action.kind === 'rollback') {
    const enabledByUs = findSourceAudit(database, action.sourceId, 'auto_enabled')
    if (enabledByUs === null) {
      process.stderr.write('源 ' + action.sourceId + ' 不是自动启用的，rollback 只管自动启用的源\n')
      return 1
    }
    setSourceEnabled(database, action.sourceId, false)
    setSourceCandidateStatus(database, enabledByUs.feedUrl, 'rolled_back')
    recordSourceAudit(database, {
      sourceId: action.sourceId,
      feedUrl: enabledByUs.feedUrl,
      action: 'rollback',
      reason: '手动回滚自动启用',
    })
    process.stdout.write('已回滚 ' + action.sourceId + '（禁用并标记候选 rolled_back）\n')
    return 0
  }

  if (!setSourceEnabled(database, action.sourceId, action.enabled)) {
    process.stderr.write('找不到源: ' + action.sourceId + '\n')
    return 1
  }

  process.stdout.write(
    '已' + (action.enabled ? '启用' : '禁用') + '源 ' + action.sourceId + '，下一轮抓取生效\n',
  )
  return 0
}

