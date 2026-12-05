import { readFileSync } from 'node:fs'

import {
  insertSource,
  listSourceAudit,
  listSourceAuditTimes,
  listSourceCandidates,
  listSources,
  recordSourceAudit,
  setSourceCandidateStatus,
  upsertSourceCandidate,
  type HotlensDatabase,
} from '@hotlens/database'
import {
  AUTO_ENABLE_PER_RUN,
  AUTO_ENABLE_REASON_TEXT,
  AUTO_ENABLE_SCORE,
  canAutoEnable,
} from '@hotlens/core'
import {
  DISCOVERY_SEEDS,
  discoverSite,
  type DiscoveredFeed,
  type DiscoveryDeps,
} from '@hotlens/source'

import { printJson } from './output'
import { normalizedFeedUrl, sourceIdFor } from './sources'

export interface DiscoverOptions {
  readonly apply: boolean
  readonly json: boolean
  readonly limit: number
  readonly seedFile?: string
}

export { AUTO_ENABLE_PER_RUN, AUTO_ENABLE_SCORE }

export interface DiscoverRunDeps extends DiscoveryDeps {
  readonly licenseHosts?: ReadonlySet<string>
}

function loadLicenseHosts(): ReadonlySet<string> {
  try {
    const path = 'fixtures/sources/auto-enable-licenses.json'
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as { hosts?: Record<string, unknown> }
    return new Set(Object.keys(parsed.hosts ?? {}))
  } catch {
    return new Set()
  }
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

export function parseDiscoverAction(
  args: readonly string[],
): { ok: true; options: DiscoverOptions } | { ok: false; error: string } {
  let apply = false
  let json = false
  let limit = DISCOVERY_SEEDS.length
  let seedFile: string | undefined

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--apply') {
      apply = true
    } else if (arg === '--json') {
      json = true
    } else if (arg === '--limit') {
      const value = args[index + 1]
      const parsed = value === undefined ? NaN : Number(value)
      if (!Number.isInteger(parsed) || parsed <= 0) return { ok: false, error: '--limit 需要一个正整数' }
      limit = parsed
      index += 1
    } else if (arg === '--seed') {
      const value = args[index + 1]
      if (value === undefined || value === '') return { ok: false, error: '--seed 需要一个文件路径' }
      seedFile = value
      index += 1
    } else {
      return { ok: false, error: '未知参数: ' + String(arg) }
    }
  }
  const options: DiscoverOptions =
    seedFile === undefined ? { apply, json, limit } : { apply, json, limit, seedFile }
  return { ok: true, options }
}

function readSeedFile(path: string): { url: string; category: string }[] {
  const text = readFileSync(path, 'utf8')
  const seeds: { url: string; category: string }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (line === '') continue
    if (!line.startsWith('http://') && !line.startsWith('https://')) continue
    seeds.push({ url: line, category: 'general' })
  }
  return seeds
}

function uniqueSourceId(feedUrl: string, taken: Set<string>): string {
  const id = sourceIdFor(feedUrl, taken)
  taken.add(id)
  return id
}

export async function runDiscover(
  database: HotlensDatabase,
  options: DiscoverOptions,
  deps: DiscoverRunDeps = {},
): Promise<number> {
  let seeds: { url: string; category: string }[]
  try {
    seeds = options.seedFile === undefined ? [...DISCOVERY_SEEDS] : readSeedFile(options.seedFile)
  } catch (error) {
    process.stderr.write('读不到种子文件: ' + (error instanceof Error ? error.message : String(error)) + '\n')
    return 1
  }
  seeds = seeds.slice(0, options.limit)

  const existing = new Set(listSources(database).map((row) => normalizedFeedUrl(row.url)))
  const takenIds = new Set(listSources(database).map((row) => row.id))
  const now = Math.floor(Date.now() / 1000)
  const discovered: DiscoveredFeed[] = []
  const applied: { id: string; feedUrl: string; score: number }[] = []
  const licenseHosts = deps.licenseHosts ?? loadLicenseHosts()
  const autoEnabledAt = listSourceAuditTimes(database, 'auto_enabled')

  for (const seed of seeds) {
    const feeds = await discoverSite(seed.url, deps)
    for (const feed of feeds) {
      if (existing.has(normalizedFeedUrl(feed.feedUrl))) continue
      existing.add(normalizedFeedUrl(feed.feedUrl))
      discovered.push(feed)
      upsertSourceCandidate(database, {
        siteUrl: feed.siteUrl,
        feedUrl: feed.feedUrl,
        title: feed.title,
        kind: feed.kind,
        score: feed.score,
        status: 'candidate',
        reasons: feed.reasons,
        discoveredAt: now,
      })

      if (!options.apply || applied.length >= AUTO_ENABLE_PER_RUN) continue
      const host = hostOf(feed.feedUrl)
      const decision = canAutoEnable({
        feedUrl: feed.feedUrl,
        score: feed.score,
        itemCount: feed.itemCount,
        robotsAllowed: true,
        licenseHost: host !== null && licenseHosts.has(host) ? host : null,
        now,
        recentAutoEnabledAt: autoEnabledAt,
        totalAutoEnabled: autoEnabledAt.length,
      })
      if (!decision.ok) {
        if (feed.score >= AUTO_ENABLE_SCORE) {
          recordSourceAudit(database, {
            sourceId: null,
            feedUrl: feed.feedUrl,
            action: 'auto_enable_denied',
            reason: decision.reason + ': ' + AUTO_ENABLE_REASON_TEXT[decision.reason],
            at: now,
          })
        }
        continue
      }
      const id = uniqueSourceId(feed.feedUrl, takenIds)
      insertSource(database, {
        id,
        name: feed.title,
        kind: 'rss',
        url: feed.feedUrl,
        category: seed.category,
        weight: 1,
        intervalMin: 60,
        enabled: true,
      })
      setSourceCandidateStatus(database, feed.feedUrl, 'enabled')
      recordSourceAudit(database, {
        sourceId: id,
        feedUrl: feed.feedUrl,
        action: 'auto_enabled',
        reason:
          'score=' + String(feed.score) + '; license=' + String(host) + '; ' + feed.reasons.join('; '),
        at: now,
      })
      applied.push({ id, feedUrl: feed.feedUrl, score: feed.score })
      autoEnabledAt.push(now)
    }
  }

  if (options.json) {
    printJson({
      seeds: seeds.length,
      discovered: discovered.length,
      applied,
      candidates: discovered,
    })
    return 0
  }

  process.stdout.write(
    '探测 ' + String(seeds.length) + ' 个种子，发现 ' + String(discovered.length) + ' 个新候选\n',
  )
  for (const feed of discovered.slice(0, 20)) {
    process.stdout.write(
      '  ' + String(feed.score).padStart(3, ' ') + '  ' + feed.title + '  ' + feed.feedUrl + '\n',
    )
  }
  if (discovered.length > 20) process.stdout.write('  …还有 ' + String(discovered.length - 20) + ' 个\n')
  if (options.apply) {
    process.stdout.write('自动启用 ' + String(applied.length) + ' 个（上限 ' + String(AUTO_ENABLE_PER_RUN) + '）\n')
    for (const entry of applied) process.stdout.write('  + ' + entry.id + '  ' + entry.feedUrl + '\n')
  } else {
    process.stdout.write('（预览；加 --apply 才会自动启用分数 ≥ ' + String(AUTO_ENABLE_SCORE) + ' 的候选）\n')
  }
  process.stdout.write('候选与审计已写入库；`hotlens discover --json` 可查看全量。\n')
  return 0
}

export function discoverSummary(database: HotlensDatabase): {
  candidates: ReturnType<typeof listSourceCandidates>
  audit: ReturnType<typeof listSourceAudit>
} {
  return {
    candidates: listSourceCandidates(database),
    audit: listSourceAudit(database, 20),
  }
}
