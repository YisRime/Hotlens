import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import {
  createDatabase,
  listBoardTopics,
  listCollectionTopics,
  listSources,
  countSearchItems,
  markDigestPushed,
  recordDelivery,
  previewPrune,
  optimizeFtsIndex,
  pruneDatabase,
  resolveDatabasePath,
  searchItems,
  type HotlensDatabase,
  type PruneResult,
} from '@hotlens/database'
import { defaultRegistry, registerBuiltinAdapters } from '@hotlens/source'

import {
  computeFacetCounts,
  isWithinRange,
  parseSearchQuery,
  rangeCutoff,
  sortHitsByRecency,
  sortHitsByRelevance,
  suggestQueryFixes,
  suggestRelatedTopics,
  type FacetOption,
} from '@hotlens/core'

import { buildStaticSite, STATIC_SEARCH_LIMIT } from './build'
import { loadRankingConfig } from './config'
import { parseSinceFlag } from './time-filter'
import { getTopicWithItems, listConsecutiveFailures, listLastFailureDetails } from '@hotlens/database'

import { assessDigestFreshness, printDoctor, printIntegrity, runDoctor, runIntegrityCheck } from './doctor'
import { assessFreshness } from './watchdog'
import {
  digestHtmlDocument,
  digestTopicTitles,
  emailChannelNotice,
  generateDigest,
  parseDigestDate,
  pushDigestToChannels,
  resolvePushChannels,
} from './digest'
import { applyBundle, exportBundle, readBundle } from './config-io'
import { parseFilterAction, printFilterHits, runFilterAction } from './filters'
import { runOnce } from './runner'
import { runTopicDetail } from './topic-detail'
import { runCategories } from './categories'
import { parseDigestWindow, runDigests } from './digests'
import { parseIntegerFlag } from './page-flags'
import { runStream } from './stream'
import { runDays } from './days'
import { runTags } from './tags'
import { parseTopicDay, parseTopicOrder, parseTopicStatus, runTopics } from './topics'
import { runExport } from './export'
import { fetchCommentary } from './commentary'
import { runImport } from './import'
import { runRuns } from './runs'
import { runStats } from './stats'
import { DEFAULT_SERVE_PORT, serveDev } from './serve'
import { isJsonMode, printJson, warn } from './output'
import { runReview } from './review'
import { collectSources, parseSourceAction, runSourceAction } from './sources'
import { parseDiscoverAction, runDiscover } from './discover'
import { createAiProvider } from './ai/provider'
import { extractItemsWithAi } from './ai/parse'
import { runDedupeAi } from './dedupe-ai'
import { generateDigestSummary } from './ai/digest'
import { generateTopicBrief } from './ai/brief'
import { parseXSmokeArgs, runXSmoke } from './x-smoke'
import { parseDeliveriesAction, runDeliveries } from './deliveries'

const COMMANDS = [
  'run',
  'serve',
  'digest',
  'build',
  'doctor',
  'filter',
  'config',
  'sources',
  'discover',
  'parse-page',
  'dedupe-ai',
  'x-smoke',
  'brief',
  'prune',
  'review',
  'search',
  'stats',
  'runs',
  'export',
  'import',
  'days',
  'tags',
  'topics',
  'topic',
  'categories',
  'digests',
  'deliveries',
  'stream',
] as const

function usage(): number {
  process.stderr.write(
    '用法: hotlens <' +
      COMMANDS.join('|') +
      '> [--db <path>]\n' +
      '  run      跑一轮抓取并落库（--only a,b 只跑指定源并忽略 interval；--dry-run 跑完回滚；--prune 顺带清理）\n' +
      '  build    产出静态站（--out DIR，默认 dist/）\n' +
      '  digest   生成日报（--today 默认 / --week 周报 / --at YYYY-MM-DD 指定某天，--out FILE 写文件，--format markdown|html（html 不配 --out 时直接打到 stdout），--config FILE，--top N，--timezone TZ，--dry-run 预览不写库）\n' +
      '  serve    起本地看板（--port N，默认 3000）\n' +
      '  doctor   源健康体检（--max-age 小时 数据过期即失败，--max-digest-age 小时 日报停摆即失败，--json）\n' +
      '  filter   管理过滤规则：list [--hits 预览每条规则影响多少话题] | add KIND TERM [WEIGHT] | remove ID | enable|disable ID\n' +
      '  config   导出/导入个人化配置：export [--out FILE] | import FILE\n' +
      '  sources  列出全部源与适配器状态（--json；enable|disable ID；opml 导出上游 RSS 源；rollback ID 撤销自动启用）\n' +
      '  discover 探测公开 feed，默认只登记候选；--apply 才按闸门启用（--json/--limit N/--seed FILE）\n' +
      '  parse-page 用 AI 把一页 HTML 收敛成条目候选（--file PATH，--base-url URL，--json；只打印不写库）\n' +
      '  x-smoke   X 官方 API 只读冒烟（--query Q，--limit 10–100，--json；无 token 明确跳过，不写库）\n' +
      '  brief     用 AI 生成话题简报（hotlens brief <id>，--json；只发标题/摘要，不写库，默认关闭）\n' +
      '  dedupe-ai 对金标准/挑战集跑规则基线；AI 开关打开时只复核灰区并允许否决（--json/--replay FILE）\n' +
      '  prune    按保留策略清理旧数据（--dry-run 预演；--run-days/--item-days/--faded-days/--metrics-per-day/--max-items 覆盖 retention）\n' +
      '  review   人工抽检去重结果，判定结果追加进金标准（--list 只看不判，--limit N，--json 只出候选清单）\n' +
      '  search   在全库条目与话题里搜关键词（--limit N，--offset N，--source ID，--tag TAG，--category C，--since 1d|7d|30d，--sort relevance|time，--json；总数与分面报全库）\n' +
      '  stats    库概览 / 话题生命周期 / 最近 N 天趋势（--days N，--json）\n' +
      '  runs     最近几轮抓取的流水（--limit N，--json）\n' +
      '  export   把整库导出成 JSON（--out FILE；--format csv + --what items|topics|sources|digests|runs|tags 导出单表，不传则打到 stdout）\n' +
      '  import   从导出的 JSON 还原（--from FILE，--dry-run 预演不落库）\n' +
      '  days     按首发日列出话题归档（--limit N，--offset N，--json）\n' +
      '  tags     标签直方图（--limit N，--json）\n' +
      '  topics   看板话题（--limit N，--offset N，--status active|faded|any，--sort score|heat|time，--day YYYY-MM-DD，--since 1d|7d|30d，--explain 展开分数拆解，--json）\n' +
      '  topic    话题详情进终端：传播顺序 / 同一天首发 / 相关话题 / 出现在日报里（hotlens topic <id>，--json）\n' +
      '  categories 分类清单（源数/条目数/最近更新，--json）\n' +
      '  digests  日报归档列表（--limit N，--offset N，--window daily|weekly，--json）\n' +
      '  deliveries 投递记录/死信（--status dead|sent|all，--limit N，--replay ID，--config FILE，--json）\n' +
      '  stream   未去重的原文流（--limit N，--offset N，--source ID，--category C，--tag TAG，--json）\n',
  )
  return 1
}

function withoutDbFlag(args: readonly string[]): string[] {
  const result: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--db') {

      index += 1
      continue
    }
    const value = args[index]
    if (value !== undefined) result.push(value)
  }
  return result
}

function report(summary: {
  readonly status: string
  readonly itemCount: number
  readonly sources: readonly {
    sourceId: string
    status: string
    itemCount: number
    ms: number
    attempts: number
  }[]
}): void {
  process.stdout.write(
    '本轮状态: ' + summary.status + '，条目 ' + String(summary.itemCount) + ' 条\n',
  )
  for (const record of summary.sources) {
    const retry = record.attempts > 1 ? '（重试 ' + String(record.attempts) + ' 次）' : ''
    process.stdout.write(
      '  ' +
        record.sourceId.padEnd(20) +
        ' ' +
        record.status.padEnd(8) +
        ' ' +
        String(record.itemCount).padStart(4) +
        ' 条  ' +
        String(record.ms).padStart(5) +
        'ms' +
        retry +
        '\n',
    )
  }
}

function flagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag)
  if (index < 0) return undefined
  const value = args[index + 1]
  if (value === undefined || value.startsWith('--')) return undefined
  return value
}

function resolveDbPath(args: readonly string[]): string {

  return resolveDatabasePath(flagValue(args, '--db') ?? process.env.HOTLENS_DB)
}

const READ_ONLY_COMMANDS = new Set([
  'build',
  'search',
  'tags',
  'stream',
  'digests',
  'categories',
  'topic',
  'topics',
  'days',
  'export',
  'runs',
  'stats',
  'doctor',
])

function openDatabase(
  command: string,
  args: readonly string[],
): { ok: true; database: HotlensDatabase } | { ok: false } {
  if (READ_ONLY_COMMANDS.has(command)) return openReadOnlyDatabase(args)
  return { ok: true, database: createDatabase(resolveDbPath(args)) }
}

function openReadOnlyDatabase(args: readonly string[]): { ok: true; database: HotlensDatabase } | { ok: false } {
  const explicit = flagValue(args, '--db') ?? process.env.HOTLENS_DB
  const path = resolveDbPath(args)
  if (explicit !== undefined && explicit !== '' && !existsSync(path)) {
    warn(
      '数据库不存在: ' +
        path +
        '\n  路径写对了吗？（只读命令不会新建空库）\n  要初始化新库：pnpm db:push 或 pnpm seed',
    )
    return { ok: false }
  }
  return { ok: true, database: createDatabase(path) }
}

function printPruneReport(result: PruneResult, dryRun: boolean): void {
  const total =
    result.runs + result.items + result.fadedTopics + result.orphanTopics + result.topicMetrics

  process.stdout.write(
    (dryRun ? '预演（未改动任何数据）' : '清理完成') +
      (dryRun ? '：共可删除 ' : '：共删除 ') +
      String(total) +
      ' 行\n',
  )
  process.stdout.write('  runs          ' + String(result.runs).padStart(6) + '\n')
  process.stdout.write('  items         ' + String(result.items).padStart(6) + '\n')
  process.stdout.write('  空话题        ' + String(result.orphanTopics).padStart(6) + '\n')
  process.stdout.write('  faded 话题    ' + String(result.fadedTopics).padStart(6) + '\n')
  process.stdout.write('  topic_metrics ' + String(result.topicMetrics).padStart(6) + '\n')

  if (dryRun) {
    process.stdout.write('\n确认无误后去掉 --dry-run 真正执行。\n')
  } else if (total > 0) {
    process.stdout.write('\n建议再跑一次 VACUUM 回收磁盘空间（sqlite3 data/hotlens.db "VACUUM"）。\n')
  }
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  const args = [...argv]
  const command = args[0]
  const rest = args.slice(1)

  registerBuiltinAdapters()

  if (command === undefined || !COMMANDS.includes(command as (typeof COMMANDS)[number])) {
    return usage()
  }

  if (command === 'build') {

    const outDir = flagValue(rest, '--out')
    const json = isJsonMode(rest)
    const built = buildStaticSite({
      ...(outDir === undefined ? {} : { outDir }),
      dbPath: resolveDbPath(rest),
      childOutputToStderr: json,
    })
    if (!built.ok) {
      warn('构建失败: ' + built.message)
      return 1
    }
    if (json) {
      printJson(built.data)
      return 0
    }
    process.stdout.write(
      '静态站已生成: ' +
        built.data.outDir +
        '（Topic ' +
        String(built.data.topics) +
        ' 个，搜索索引 ' +
        String(built.data.searchEntries) +
        ' 条，话题 JSON ' +
        String(built.data.topicPages) +
        ' 页，条目 JSON ' +
        String(built.data.itemPages) +
        ' 页，日报 JSON ' +
        String(built.data.digestPages) +
        ' 页）\n',
    )
    return 0
  }

  if (command === 'digest') {

    const isWeekly = rest.includes('--week') && !rest.includes('--today')
    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {

    const atArgument = flagValue(rest, '--at')
    let atNow: number | undefined
    if (atArgument !== undefined) {
      const parsed = parseDigestDate(atArgument)
      if (parsed === null) {
        warn('--at 需要 YYYY-MM-DD 形式的真实日期: ' + atArgument)
        return 1
      }
      atNow = parsed
    }

    const top = parseIntegerFlag(flagValue(rest, '--top'), '--top', { min: 1 })
    if (!top.ok) {
      warn(top.message)
      return 1
    }

    const topN = flagValue(rest, '--top') === undefined ? undefined : top.value

    const timezoneArgument = flagValue(rest, '--timezone')
    if (timezoneArgument !== undefined) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezoneArgument })
      } catch {
        warn('--timezone 不是合法时区: ' + timezoneArgument)
        return 1
      }
    }

    const digestOptions: {
      window: 'daily' | 'weekly'
      now?: number
      topN?: number
      timezone?: string

      configPath?: string
    } = {
      window: isWeekly ? 'weekly' : 'daily',
      ...(atNow === undefined ? {} : { now: atNow }),
      ...(topN === undefined ? {} : { topN }),
      ...(timezoneArgument === undefined ? {} : { timezone: timezoneArgument }),
    }

    let commentary: string | undefined

    const configPath = flagValue(rest, '--config')
    if (configPath !== undefined) digestOptions.configPath = configPath
    const configLoad = loadRankingConfig(configPath)

    if (configLoad.fallbackReason !== null) warn('ranking 配置回落默认：' + configLoad.fallbackReason)
    const commentaryConfig = configLoad.config.digest.commentary
    const aiConfig = configLoad.config.ai
    if (aiConfig.enabled && aiConfig.digest.enabled) {

      const titles = digestTopicTitles(database, digestOptions).slice(0, aiConfig.digest.max_topics)
      const result = await generateDigestSummary(titles, createAiProvider(aiConfig))
      if (result.ok) {
        commentary = result.data
      } else {
        warn('AI 分组摘要失败（日报照常生成）: ' + result.message)
      }
    } else if (commentaryConfig.enabled) {
      const result = await fetchCommentary(digestTopicTitles(database, digestOptions), commentaryConfig)
      if (result.ok) {
        commentary = result.data
      } else if (result.code !== 'disabled') {
        warn('点评生成失败（日报照常生成）: ' + result.message)
      }
    }

    const dryRun = rest.includes('--dry-run')
    let digest
    if (dryRun) {
      database.sqlite.exec('BEGIN')
      try {
        digest = generateDigest(database, {
          ...digestOptions,
          ...(commentary === undefined ? {} : { commentary }),
        })
      } finally {
        database.sqlite.exec('ROLLBACK')
      }
    } else {
      digest = generateDigest(database, {
        ...digestOptions,
        ...(commentary === undefined ? {} : { commentary }),
      })
    }
      if (!digest.ok) {
        process.stderr.write('日报生成失败: ' + digest.message + '\n')
        return 1
      }

      const json = isJsonMode(rest)
      const outPath = flagValue(rest, '--out')
      const format = flagValue(rest, '--format') ?? 'markdown'
      if (format !== 'markdown' && format !== 'html') {
        warn('--format 只能是 markdown / html: ' + format)
        return 1
      }

      if (outPath !== undefined) {
        const content =
          format === 'html' ? digestHtmlDocument(digest.data.markdown) : digest.data.markdown
        writeFileSync(outPath, content, 'utf8')
      }

      const channelsConfig = loadRankingConfig(configPath).config.digest.channels
      const channels = resolvePushChannels(channelsConfig)

      const emailNotice = emailChannelNotice(channelsConfig.email)
      if (emailNotice !== null) {
        process.stderr.write(emailNotice + '\n')
      }
      const pushes = dryRun ? [] : await pushDigestToChannels(channels, digest.data.markdown)
      if (!dryRun) {
        for (const push of pushes) {
          const channel = channels.find((item) => item.name === push.channel)
          if (channel === undefined) continue
          recordDelivery(database, {
            digestId: digest.data.digestId,
            channel: push.channel,
            url: channel.url,
            status: push.ok ? 'sent' : 'dead',
            attempts: push.attempts ?? 1,
            lastError: push.ok ? null : push.message,
            at: Math.floor(Date.now() / 1000),
          })
        }
      }

      const delivered = pushes.filter((push) => push.ok).map((push) => push.channel)
      if (delivered.length > 0) {
        markDigestPushed(database, digest.data.digestId, delivered.join(','))
      }

      if (json) {
        printJson({ ...digest.data, outPath: outPath ?? null, format, pushes, dryRun })
        return 0
      }

      if (dryRun) process.stdout.write('（dry-run：未写库、未推送）\n')
      if (outPath === undefined) {

        process.stdout.write(
          (format === 'html' ? digestHtmlDocument(digest.data.markdown) : digest.data.markdown) +
            '\n',
        )
      } else {
        process.stdout.write('日报已写入: ' + outPath + '\n')
      }
      for (const push of pushes) {
        process.stdout.write(push.channel + ': ' + push.message + '\n')
      }
      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'config') {

    const [sub, ...subRest] = rest
    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      if (sub === undefined || sub === 'export') {
        const out = flagValue(subRest, '--out')
        const result = exportBundle(
          database,
          out === undefined ? { now: Math.floor(Date.now() / 1000) } : { out, now: Math.floor(Date.now() / 1000) },
        )
        if (!result.ok) {
          process.stderr.write(result.message + '\n')
          return 1
        }
        process.stdout.write('已导出配置: ' + result.data + '\n')
        return 0
      }

      if (sub === 'import') {
        const path = subRest.find((argument) => !argument.startsWith('--'))
        if (path === undefined) {
          process.stderr.write('用法: hotlens config import FILE\n')
          return 1
        }
        const loaded = readBundle(path)
        if (!loaded.ok) {
          process.stderr.write(loaded.message + '\n')
          return 1
        }
        const applied = applyBundle(database, loaded.data)
        if (!applied.ok) {
          process.stderr.write(applied.message + '\n')
          return 1
        }
        process.stdout.write(
          '已导入: ' + applied.data.rankingPath + '（' + String(applied.data.filterCount) + ' 条规则）\n',
        )
        process.stdout.write('下一轮抓取生效。\n')
        return 0
      }

      process.stderr.write('未知子命令: ' + sub + '（可用 export / import）\n')
      return 1
    } finally {
      database.close()
    }
  }
  if (command === 'filter') {

    if (rest.includes('--hits')) {
      const opened = openDatabase(command, rest)
      if (!opened.ok) return 1
      const database = opened.database
      try {
        return printFilterHits(database, isJsonMode(rest))
      } finally {
        database.close()
      }
    }

    const action = parseFilterAction(withoutDbFlag(rest))
    if ('error' in action) {
      process.stderr.write(action.error + '\n')
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runFilterAction(database, action)
    } finally {
      database.close()
    }
  }

  if (command === 'search') {

    const VALUE_FLAGS = new Set(['--limit', '--offset', '--source', '--tag', '--category', '--since', '--sort', '--db'])
    const positional: string[] = []
    const args = withoutDbFlag(rest)
    for (let index = 0; index < args.length; index += 1) {
      const arg = args[index] ?? ''
      if (arg.startsWith('--')) {
        if (VALUE_FLAGS.has(arg)) index += 1
        continue
      }
      positional.push(arg)
    }
    const keyword = positional.join(' ').trim()
    if (keyword === '') {
      warn(
        '用法: hotlens search <关键词> [--limit N] [--offset N] [--source ID] [--tag TAG] [--category C] [--since 1d|7d|30d] [--sort relevance|time] [--json]',
      )
      return 1
    }

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const sinceResult = parseSinceFlag(flagValue(rest, '--since'))
    if (!sinceResult.ok) {
      warn(sinceResult.message)
      return 1
    }
    const since = sinceResult.data
    const nowSeconds = Math.floor(Date.now() / 1000)

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const offset = parseIntegerFlag(flagValue(rest, '--offset'), '--offset', { min: 0 })
      if (!offset.ok) {
        warn(offset.message)
        return 1
      }

      const parsedQuery = parseSearchQuery({
        q: keyword,
        tag: flagValue(rest, '--tag') ?? null,
        source: flagValue(rest, '--source') ?? null,
        category: flagValue(rest, '--category') ?? null,
        range: flagValue(rest, '--since') ?? null,
        sort: flagValue(rest, '--sort') ?? null,
        limit: limit.value,
        offset: offset.value,
      })
      if (!parsedQuery.ok) {
        warn(parsedQuery.message)
        return 1
      }

      const sortArgument = flagValue(rest, '--sort')
      if (sortArgument !== undefined && sortArgument !== 'relevance' && sortArgument !== 'time') {
        warn('--sort 只能是 relevance / time: ' + sortArgument)
        return 1
      }
      const sortByTime = sortArgument === 'time'

      const filterOptions = {
        ...(flagValue(rest, '--source') === undefined ? {} : { sourceId: flagValue(rest, '--source') }),
        ...(flagValue(rest, '--tag') === undefined ? {} : { tag: flagValue(rest, '--tag') }),
        ...(flagValue(rest, '--category') === undefined
          ? {}
          : { category: flagValue(rest, '--category') }),
      }

      const candidates = searchItems(database, keyword, STATIC_SEARCH_LIMIT, filterOptions)

      const inRange = candidates.filter((hit) => isWithinRange(hit.fetchedAt, since, nowSeconds))
      const ordered = sortByTime ? sortHitsByRecency(inRange) : sortHitsByRelevance(inRange, keyword)
      const hits = ordered.slice(offset.value, offset.value + limit.value)
      const lowered = keyword.toLowerCase()

      const categoryFilter = flagValue(rest, '--category')
      const categorySources = new Set(
        categoryFilter === undefined
          ? []
          : listSources(database)
              .filter((source) => source.category === categoryFilter)
              .map((source) => source.id),
      )

      const sourceFilter = flagValue(rest, '--source')

      const boardTopics = listBoardTopics(database, { limit: STATIC_SEARCH_LIMIT, status: 'any' })
      const topics = boardTopics
        .filter((topic) => topic.canonicalTitle.toLowerCase().includes(lowered))

        .filter((topic) => isWithinRange(topic.lastSeenAt, since, nowSeconds))
        .filter(
          (topic) =>
            categoryFilter === undefined ||
            topic.members.some((member) => categorySources.has(member.sourceId)),
        )

        .filter(
          (topic) =>
            sourceFilter === undefined ||
            topic.members.some((member) => member.sourceId === sourceFilter),
        )
      const sourceNameById = new Map(
        listSources(database).map((source) => [source.id, source.name] as const),
      )
      const topicTagsById = new Map(
        listCollectionTopics(database, STATIC_SEARCH_LIMIT).map((topic) => [topic.id, topic.tags] as const),
      )
      const related =
        topics.length === 0
          ? []
          : suggestRelatedTopics(
              { title: topics[0]!.canonicalTitle, tags: topicTagsById.get(topics[0]!.id) ?? [] },
              boardTopics
                .filter((topic) => !topics.some((hit) => hit.id === topic.id))
                .map((topic) => ({
                  id: topic.id,
                  title: topic.canonicalTitle,
                  score: topic.score,
                  tags: topicTagsById.get(topic.id) ?? [],
                })),
              3,
            )

      const cutoff = rangeCutoff(since, nowSeconds)
      const totalMatches = countSearchItems(database, keyword, {
        ...(sourceFilter === undefined ? {} : { sourceId: sourceFilter }),
        ...(flagValue(rest, '--tag') === undefined ? {} : { tag: flagValue(rest, '--tag') }),
        ...(categoryFilter === undefined ? {} : { category: categoryFilter }),
        ...(cutoff === null ? {} : { fetchedSince: cutoff }),
      })

      const categoryBySource = new Map(
        listSources(database).map((source) => [source.id, source.category] as const),
      )
      const facets = computeFacetCounts(
        candidates.map((hit) => ({
          title: hit.title,
          summary: hit.summary ?? '',
          fetchedAt: hit.fetchedAt,
          category: categoryBySource.get(hit.sourceId) ?? '',
          sourceId: hit.sourceId,
          tags: hit.tags,
        })),
        {
          keyword: '',
          category: categoryFilter ?? null,
          sourceId: sourceFilter ?? null,
          tag: flagValue(rest, '--tag') ?? null,
          range: since,
          now: nowSeconds,
        },
      )

      if (isJsonMode(rest)) {
        printJson({
          query: keyword,

          since: since ?? null,
          facets: {
            categories: facets.categories,
            sources: facets.sources,
            tags: facets.tags,
          },
          items: hits.map((hit) => ({
            id: hit.id,
            title: hit.title,
            url: hit.url,
            sourceId: hit.sourceId,
            sourceName: sourceNameById.get(hit.sourceId) ?? hit.sourceId,
            publishedAt: hit.publishedAt,
          })),
          topics: topics.map((topic) => ({
            id: topic.id,
            title: topic.canonicalTitle,
            platformCount: topic.platformCount,
            url: topic.canonicalUrl,

            heat: topic.heat,
            score: topic.score,
            lastSeenAt: topic.lastSeenAt,

            status: topic.status,
          })),
          related: related.map((item) => ({ id: item.id, title: item.title, reasons: item.reasons })),
          suggestions:
            hits.length === 0 && topics.length === 0
              ? suggestQueryFixes(keyword, {
                  tags: facets.tags.map((option) => option.value),
                  sources: [...sourceNameById.values()],
                  categories: [...new Set(categoryBySource.values())],
                  hasFilters:
                    categoryFilter !== undefined ||
                    sourceFilter !== undefined ||
                    flagValue(rest, '--tag') !== undefined,
                })
              : [],
        })
        return 0
      }

      process.stdout.write(
        '条目 显示 ' + String(hits.length) + ' 条 / 共 ' + String(totalMatches) + ' 条匹配 · ' +
          String(topics.length) + ' 个话题（' + keyword + '）' +
          (offset.value > 0 ? ' · 条目从第 ' + String(offset.value + 1) + ' 条起' : '') +
          '\n',
      )

      const facetLine = (label: string, options: readonly FacetOption[], nameOf?: (value: string) => string): string => {
        if (options.length === 0) return ''
        const shown = options.slice(0, 5)
        const parts = shown.map((option) => (nameOf ? nameOf(option.value) : option.value) + ' ' + String(option.count))
        const more = options.length > shown.length ? ' …等 ' + String(options.length) + ' 项' : ''
        return label + ' ' + parts.join(' · ') + more
      }
      const facetLines = [
        facetLine('分类', facets.categories),
        facetLine('来源', facets.sources, (id) => sourceNameById.get(id) ?? id),
        facetLine('标签', facets.tags),
      ].filter((line) => line !== '')
      if (facetLines.length > 0) {
        process.stdout.write('\n' + facetLines.join('\n') + '\n')
      }
      if (topics.length > 0) {
        process.stdout.write('\n话题\n')
        for (const topic of topics) {
          process.stdout.write(
            '  · ' +
              topic.canonicalTitle +
              '（' +
              String(topic.platformCount) +
              ' 个平台' +
              (topic.status === 'faded' ? '，已退场' : '') +
              '）\n',
          )
        }
      }
      if (hits.length > 0) {
        process.stdout.write('\n条目\n')
        for (const hit of hits) {
          const sourceName = sourceNameById.get(hit.sourceId) ?? hit.sourceId
          process.stdout.write('  · [' + sourceName + '] ' + hit.title + '\n    ' + hit.url + '\n')
        }
      }
      if (related.length > 0) {
        process.stdout.write('\n相关话题\n')
        for (const item of related) {
          process.stdout.write('  · ' + item.title + '（' + item.reasons.join(' · ') + '）\n')
        }
      }
      const fixes =
        hits.length === 0 && topics.length === 0
          ? suggestQueryFixes(keyword, {
              tags: facets.tags.map((option) => option.value),
              sources: [...sourceNameById.values()],
              categories: [...new Set(categoryBySource.values())],
              hasFilters:
                categoryFilter !== undefined ||
                sourceFilter !== undefined ||
                flagValue(rest, '--tag') !== undefined,
            })
          : []
      if (hits.length === 0 && topics.length === 0) {
        process.stdout.write('没有命中的条目或话题。\n')
        if (fixes.length > 0) {
          process.stdout.write('可以试试：' + fixes.map((fix) => fix.label).join('；') + '\n')
        }
      }
      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'import') {

    const from = flagValue(rest, '--from')
    if (from === undefined) {
      warn('用法: hotlens import --from FILE [--json]')
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runImport(database, {
        from,
        json: isJsonMode(rest),
        dryRun: rest.includes('--dry-run'),
      })
    } finally {
      database.close()
    }
  }

  if (command === 'tags') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runTags(database, { limit: limit.value, json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'stream') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const offset = parseIntegerFlag(flagValue(rest, '--offset'), '--offset', { min: 0 })
    if (!offset.ok) {
      warn(offset.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runStream(database, {
        offset: offset.value,
        limit: limit.value,
        sourceId: flagValue(rest, '--source'),
        category: flagValue(rest, '--category'),
        tag: flagValue(rest, '--tag'),
        json: isJsonMode(rest),
      })
    } finally {
      database.close()
    }
  }

  if (command === 'deliveries') {
    const action = parseDeliveriesAction(rest)
    if ('error' in action) {
      warn(action.error)
      return 1
    }
    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    try {
      return await runDeliveries(opened.database, action, flagValue(rest, '--config'))
    } finally {
      opened.database.close()
    }
  }

  if (command === 'digests') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }
    const offset = parseIntegerFlag(flagValue(rest, '--offset'), '--offset', { min: 0 })
    if (!offset.ok) {
      warn(offset.message)
      return 1
    }

    const window = parseDigestWindow(flagValue(rest, '--window'))
    if (flagValue(rest, '--window') !== undefined && window === null) {
      warn('--window 只能是 daily / weekly: ' + String(flagValue(rest, '--window')))
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runDigests(database, { limit: limit.value, offset: offset.value, window, json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'categories') {

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runCategories(database, { json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'topic') {

    const args = withoutDbFlag(rest)
    const id = args.find((arg) => !arg.startsWith('--'))
    if (id === undefined || id === '') {
      warn('用法: hotlens topic <id> [--json]（id 见 hotlens topics 或看板话题页）')
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const result = runTopicDetail(database, { id, json: isJsonMode(rest) })
      if (!result.ok) {
        warn(result.message)
        return 1
      }
      return result.data
    } finally {
      database.close()
    }
  }

  if (command === 'brief') {

    const args = withoutDbFlag(rest)
    const id = args.find((arg) => !arg.startsWith('--'))
    if (id === undefined || id === '') {
      warn('用法: hotlens brief <id> [--json]（id 见 hotlens topics）')
      return 1
    }
    const ranking = loadRankingConfig()
    const ai = ranking.config.ai
    if (!ai.enabled || !ai.brief.enabled) {
      warn('AI 简报未启用：在 config/ranking.yaml 设置 ai.enabled: true 与 ai.brief.enabled: true')
      return 1
    }
    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const detail = getTopicWithItems(database, id)
      if (detail === undefined) {
        warn('话题不存在: ' + id)
        return 1
      }
      const sourceNameById = new Map(listSources(database).map((source) => [source.id, source.name] as const))
      const items = detail.items.slice(0, ai.brief.max_items).map((item) => ({
        title: item.title,
        summary: item.summary,
        sourceName: sourceNameById.get(item.sourceId) ?? item.sourceId,
      }))
      const result = await generateTopicBrief({ title: detail.topic.canonicalTitle, items }, createAiProvider(ai))
      if (!result.ok) {
        warn('AI 简报失败（不影响规则内容）: ' + result.message)
        return 1
      }
      if (isJsonMode(rest)) {
        printJson({ topicId: detail.topic.id, title: detail.topic.canonicalTitle, brief: result.data })
      } else {
        process.stdout.write(result.data + '\n')
      }
      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'topics') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const offset = parseIntegerFlag(flagValue(rest, '--offset'), '--offset', { min: 0 })
    if (!offset.ok) {
      warn(offset.message)
      return 1
    }

    const status = parseTopicStatus(flagValue(rest, '--status'))
    if (status === null) {
      warn('--status 只能是 active / faded / any: ' + String(flagValue(rest, '--status')))
      return 1
    }

    const sinceResult = parseSinceFlag(flagValue(rest, '--since'))
    if (!sinceResult.ok) {
      warn(sinceResult.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const orderBy = parseTopicOrder(flagValue(rest, '--sort'))
      if (orderBy === null) {
        warn('--sort 只能是 score / heat / time: ' + String(flagValue(rest, '--sort')))
        return 1
      }

      const day = parseTopicDay(flagValue(rest, '--day'))
      if (!day.ok) {
        warn('--day 必须是 YYYY-MM-DD: ' + String(flagValue(rest, '--day')))
        return 1
      }

      const cutoff = rangeCutoff(sinceResult.data, Math.floor(Date.now() / 1000))

      return runTopics(database, {
        limit: limit.value,
        offset: offset.value,
        status,
        orderBy,
        day: day.day,
        lastSeenSince: cutoff,
        json: isJsonMode(rest),
        explain: rest.includes('--explain'),
      })
    } finally {
      database.close()
    }
  }

  if (command === 'days') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 30, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }
    const offset = parseIntegerFlag(flagValue(rest, '--offset'), '--offset', { fallback: 0, min: 0 })
    if (!offset.ok) {
      warn(offset.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runDays(database, { limit: limit.value, offset: offset.value, json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'export') {

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {

      const formatArgument = flagValue(rest, '--format')
      if (formatArgument !== undefined && formatArgument !== 'json' && formatArgument !== 'csv') {
        warn('--format 只支持 json / csv: ' + formatArgument)
        return 1
      }
      const format = formatArgument === 'csv' ? 'csv' : 'json'

      const whatArgument = flagValue(rest, '--what')
      if (
        whatArgument !== undefined &&
        whatArgument !== 'items' &&
        whatArgument !== 'topics' &&
        whatArgument !== 'sources' &&
        whatArgument !== 'digests' &&
        whatArgument !== 'runs' &&
        whatArgument !== 'tags'
      ) {
        warn('--what 只支持 items / topics / sources / digests / runs / tags: ' + whatArgument)
        return 1
      }
      const what =
        whatArgument === 'topics'
          ? 'topics'
          : whatArgument === 'sources'
            ? 'sources'
            : whatArgument === 'digests'
              ? 'digests'
              : whatArgument === 'runs'
                ? 'runs'
                : whatArgument === 'tags'
                  ? 'tags'
                  : 'items'
      return runExport(database, { out: flagValue(rest, '--out'), format, what })
    } finally {
      database.close()
    }
  }

  if (command === 'runs') {

    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 20, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runRuns(database, { limit: limit.value, json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'stats') {

    const days = parseIntegerFlag(flagValue(rest, '--days'), '--days', { fallback: 14, min: 1 })
    if (!days.ok) {
      warn(days.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return runStats(database, { days: days.value, json: isJsonMode(rest) })
    } finally {
      database.close()
    }
  }

  if (command === 'review') {

    const listOnly = rest.includes('--list') || isJsonMode(rest)
    const limit = parseIntegerFlag(flagValue(rest, '--limit'), '--limit', { fallback: 10, min: 1 })
    if (!limit.ok) {
      warn(limit.message)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {

      const result = await runReview(database, {
        limit: limit.value,
        listOnly,
        quiet: isJsonMode(rest),
      })
      if (isJsonMode(rest)) {
        printJson({
          goldPath: result.goldPath,
          candidates: result.candidates,
          added: result.added,
        })
      }
      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'prune') {

    const dryRun = rest.includes('--dry-run')
    const retention = loadRankingConfig().config.retention
    const readDays = (flag: string, min: number): number | undefined => {
      const argument = flagValue(rest, flag)
      if (argument === undefined) return undefined
      const parsed = parseIntegerFlag(argument, flag, { min })
      if (!parsed.ok) throw new Error(parsed.message)
      return parsed.value
    }
    let runDays: number | undefined
    let itemDays: number | undefined
    let fadedDays: number | undefined
    let metricsPerDay: number | undefined
    let maxItems: number | undefined
    try {
      runDays = readDays('--run-days', 1)
      itemDays = readDays('--item-days', 1)
      fadedDays = readDays('--faded-days', 1)
      metricsPerDay = readDays('--metrics-per-day', 1)
      maxItems = readDays('--max-items', 0)
    } catch (error) {
      warn(error instanceof Error ? error.message : String(error))
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const options = {
        runRetentionDays: runDays ?? retention.run_days,
        itemRetentionDays: itemDays ?? retention.item_days,
        fadedTopicRetentionDays: fadedDays ?? retention.faded_days,
        topicMetricsPerDay: metricsPerDay ?? retention.metrics_per_day,
        maxItems: maxItems ?? retention.max_items,
      }
      const result = dryRun ? previewPrune(database, options) : pruneDatabase(database, options)

      if (!dryRun) optimizeFtsIndex(database)

      if (isJsonMode(rest)) {
        printJson({ dryRun, ...result })
        return 0
      }

      printPruneReport(result, dryRun)
      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'discover') {

    const action = parseDiscoverAction(withoutDbFlag(rest))
    if ('error' in action) {
      warn(action.error)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      return await runDiscover(database, action.options)
    } finally {
      database.close()
    }
  }

  if (command === 'dedupe-ai') {

    const aiConfig = loadRankingConfig().config.ai
    const replayFile = flagValue(rest, '--replay')
    return await runDedupeAi(
      {
        json: isJsonMode(rest),
        aiEnabled: aiConfig.enabled && aiConfig.dedupe.enabled,
        maxPairs: aiConfig.dedupe.max_pairs,
        ...(replayFile === undefined ? {} : { replayFile }),
      },
      aiConfig.enabled ? createAiProvider(aiConfig) : null,
    )
  }

  if (command === 'parse-page') {

    const file = flagValue(rest, '--file')
    if (file === undefined || file === '') {
      warn('缺少页面文件（用法：hotlens parse-page --file PATH [--base-url URL] [--json]）')
      return 1
    }
    if (!existsSync(file)) {
      warn('页面文件不存在: ' + file)
      return 1
    }
    const aiConfig = loadRankingConfig().config.ai
    if (!aiConfig.enabled) {
      warn('AI 未启用：在 config/ranking.yaml 的 ai.enabled 打开，并填写 endpoint/model')
      return 1
    }
    const html = readFileSync(file, 'utf8')
    const report = await extractItemsWithAi(html, flagValue(rest, '--base-url'), createAiProvider(aiConfig))
    if (isJsonMode(rest)) {
      printJson(report)
      return 0
    }
    process.stdout.write('页面：' + (report.pageTitle || '(无标题)') + ' · 链接 ' + String(report.linkCount) + ' 条\n')
    if (report.candidates.length === 0) process.stdout.write('没有可用条目候选（不写库）。\n')
    report.candidates.forEach((candidate, index) => {
      process.stdout.write(
        '  ' + String(index + 1) + '. ' + candidate.title + '\n' +
          '     ' + candidate.url + '\n',
      )
    })
    if (report.rejected > 0) process.stdout.write('规则拒绝 ' + String(report.rejected) + ' 条\n')
    for (const diagnostic of report.diagnostics) process.stdout.write('诊断：' + diagnostic + '\n')
    process.stdout.write('以上仅为候选，未写入数据库。\n')
    return 0
  }

  if (command === 'x-smoke') {

    let options
    try {
      options = parseXSmokeArgs(withoutDbFlag(rest))
    } catch (error) {
      warn(error instanceof Error ? error.message : String(error))
      return 1
    }
    return runXSmoke(options)
  }

  if (command === 'sources') {

    const action = parseSourceAction(withoutDbFlag(rest))
    if ('error' in action) {
      warn(action.error)
      return 1
    }

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {

      if (action.kind === 'list' && isJsonMode(rest)) {
        printJson(collectSources(database))
        return 0
      }
      return runSourceAction(database, action)
    } finally {
      database.close()
    }
  }

  if (command === 'doctor') {

    const opened = openDatabase(command, rest)
    if (!opened.ok) return 1
    const database = opened.database
    try {
      const now = Math.floor(Date.now() / 1000)
      const reports = runDoctor(database, now)
      const streaks = listConsecutiveFailures(database)
      if (isJsonMode(rest)) {

        printJson(
          reports.map((report) => ({
            ...report,
            consecutiveFailures: streaks[report.sourceId] ?? 0,
          })),
        )
      } else {
        printDoctor(reports, listLastFailureDetails(database), new Map(Object.entries(streaks)))

        process.stdout.write(
          assessDigestFreshness(database, { now, maxAgeHours: Number.POSITIVE_INFINITY }).message + '\n',
        )

        printIntegrity(runIntegrityCheck(database))
      }

      const maxDigestAgeArgument = flagValue(rest, '--max-digest-age')
      if (maxDigestAgeArgument !== undefined) {
        const maxDigestHours = Number(maxDigestAgeArgument)
        if (!Number.isFinite(maxDigestHours) || maxDigestHours <= 0) {
          process.stderr.write('--max-digest-age 需要一个正数小时值\n')
          return 2
        }
        const digest = assessDigestFreshness(database, { now, maxAgeHours: maxDigestHours })
        if (!isJsonMode(rest)) process.stdout.write(digest.message + '\n')
        if (digest.stale) {
          process.stderr.write(digest.message + '\n')
          return 1
        }
      }

      const maxAgeArgument = flagValue(rest, '--max-age')
      if (maxAgeArgument !== undefined) {
        const maxAgeHours = Number(maxAgeArgument)
        if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
          process.stderr.write('--max-age 需要一个正数小时值\n')
          return 2
        }

        const freshness = assessFreshness(database, { now, maxAgeHours })
        if (freshness.stale) {
          process.stderr.write('数据过期: ' + freshness.message + '\n')
          return 1
        }
        if (!isJsonMode(rest)) {
          process.stdout.write(freshness.message + '\n')
        }
      }

      return 0
    } finally {
      database.close()
    }
  }

  if (command === 'serve') {

    const portFlag = parseIntegerFlag(flagValue(rest, '--port'), '--port', {
      fallback: DEFAULT_SERVE_PORT,
      min: 1,
      max: 65535,
    })
    if (!portFlag.ok) {
      process.stderr.write(portFlag.message + '\n')
      return 1
    }
    const port = portFlag.value

    const dbPath = flagValue(rest, '--db') ?? process.env.HOTLENS_DB
    const served = serveDev(dbPath === undefined ? { port } : { port, dbPath })
    process.stdout.write('看板已启动: ' + served.url + '（Ctrl+C 停止）\n')

    return await new Promise<number>((resolve) => {
      served.process.once('exit', (code) => {
        resolve(code ?? 0)
      })
      served.process.once('error', (error) => {
        process.stderr.write('启动失败: ' + error.message + '\n')
        resolve(1)
      })
    })
  }

  const opened = openDatabase(command, rest)
  if (!opened.ok) return 1
  const database = opened.database

  const ranking = loadRankingConfig()
  if (ranking.fallbackReason !== null) {
    process.stderr.write('ranking.yaml 回落默认配置：' + ranking.fallbackReason + '\n')
  }

  try {

    const onlyArgument = flagValue(rest, '--only')
    const onlySourceIds =
      onlyArgument === undefined
        ? undefined
        : onlyArgument
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id !== '')

    const dryRun = rest.includes('--dry-run')
    if (dryRun) {
      database.sqlite.exec('BEGIN')
    }

    const result = await runOnce(database, defaultRegistry.list(), {
      trigger: 'cli',
      ranking: ranking.config,
      ...(onlySourceIds === undefined ? {} : { onlySourceIds }),
    })

    if (dryRun) {
      database.sqlite.exec('ROLLBACK')
      if (!isJsonMode(rest)) {
        process.stderr.write('（--dry-run：本轮结果已回滚，数据库未变）\n')
      }
    }
    if (!result.ok) {
      process.stderr.write('抓取失败: ' + result.message + '\n')
      return 1
    }
    if (isJsonMode(rest)) {
      printJson(result.data)
    } else {
      report(result.data)
    }

    if (rest.includes('--prune')) {
      const retention = loadRankingConfig().config.retention
      const pruned = pruneDatabase(database, {
        runRetentionDays: retention.run_days,
        itemRetentionDays: retention.item_days,
        fadedTopicRetentionDays: retention.faded_days,
        topicMetricsPerDay: retention.metrics_per_day,
        maxItems: retention.max_items,
      })
      const total =
        pruned.runs + pruned.items + pruned.fadedTopics + pruned.orphanTopics + pruned.topicMetrics
      if (isJsonMode(rest)) {

        warn('已按保留策略清理 ' + String(total) + ' 行')
      } else if (total > 0) {
        process.stdout.write('已按保留策略清理 ' + String(total) + ' 行\n')
      }
    }

    if (!isJsonMode(rest) && result.data.stored.topicsMuted > 0) {
      process.stdout.write(
        '已按过滤规则屏蔽 ' + String(result.data.stored.topicsMuted) + ' 个 Topic\n',
      )
    }

    if (!isJsonMode(rest) && result.data.stored.topicsFaded > 0) {
      process.stdout.write(
        '已标记退场 ' + String(result.data.stored.topicsFaded) + ' 个 Topic（长期没有新报道）\n',
      )
    }
    return result.data.status === 'failed' ? 1 : 0
  } finally {
    database.close()
  }
}

const entry = process.argv[1]
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main().then(
    (code) => {
      process.exitCode = code
    },
    (error: unknown) => {
      process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n')
      process.exitCode = 1
    },
  )
}
