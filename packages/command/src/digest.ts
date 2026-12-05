import type { DigestEntry, DigestHeadline, DigestWindow } from '@hotlens/core'
import { createHmac } from 'node:crypto'
import { resolveSafeUrl } from '@hotlens/source'

import { renderDigestHtml, renderDigestMarkdown } from '@hotlens/core'
import { err, ok, type Result } from '@hotlens/util'

import {
  listBoardTopics,
  listSources,
  listHeadlinesBySource,
  saveDigest,
  type HotlensDatabase,
} from '@hotlens/database'

import { loadRankingConfig } from './config'

const DAY_SECONDS = 24 * 60 * 60

const WEEK_SECONDS = 7 * DAY_SECONDS

const PUSH_TIMEOUT_MS = 10_000

const DIGEST_TOPIC_LIMIT = 1000

export function parseDigestDate(input: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim())
  if (match === null) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const start = Date.UTC(year, month - 1, day)
  const parsed = new Date(start)

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null
  }

  return Math.floor(start / 1000) + 86_400 - 1
}

export interface DigestPushResult {
  readonly channel: string
  readonly ok: boolean
  readonly message: string

  readonly attempts?: number
}

export interface DigestResult {
  readonly digestId: number
  readonly markdown: string
  readonly topicCount: number
  readonly startedAt: number
  readonly endedAt: number
}

export function digestHtmlDocument(markdown: string): string {
  return (
    '<!doctype html>\n<html lang="zh-CN">\n<head><meta charset="utf-8"><title>HotLens 日报</title></head>\n<body>\n' +
    renderDigestHtml(markdown) +
    '\n</body>\n</html>\n'
  )
}

export interface GenerateDigestOptions {
  readonly window?: DigestWindow

  readonly now?: number

  readonly topN?: number

  readonly timezone?: string

  readonly commentary?: string

  readonly configPath?: string
}

function selectDigestTopics(
  database: HotlensDatabase,
  options: GenerateDigestOptions,
): { now: number; window: DigestWindow; startedAt: number; topics: ReturnType<typeof listBoardTopics> } {
  const now = options.now ?? Math.floor(Date.now() / 1000)
  const window = options.window ?? 'daily'
  const span = window === 'daily' ? DAY_SECONDS : WEEK_SECONDS
  const startedAt = now - span

  const topics = listBoardTopics(database, { limit: DIGEST_TOPIC_LIMIT, lastSeenSince: startedAt })
  return { now, window, startedAt, topics }
}

export function digestTopicTitles(
  database: HotlensDatabase,
  options: GenerateDigestOptions = {},
): string[] {
  const { topics } = selectDigestTopics(database, options)
  const topN = options.topN ?? loadRankingConfig(options.configPath).config.digest.top_n
  return topics.slice(0, topN).map((topic) => topic.canonicalTitle)
}

export function generateDigest(
  database: HotlensDatabase,
  options: GenerateDigestOptions = {},
): Result<DigestResult, 'digest_failed'> {

  const ranking = loadRankingConfig(options.configPath)
  const { now, window, startedAt, topics } = selectDigestTopics(database, options)

  const sourceNameById = new Map(listSources(database).map((source) => [source.id, source.name] as const))

  const entries: DigestEntry[] = topics.map((topic) => ({
    title: topic.canonicalTitle,
    url: topic.canonicalUrl,
    heat: topic.heat,
    platformCount: topic.platformCount,

    platforms: [...new Set(topic.members.map((member) => member.sourceId))].map(
      (id) => sourceNameById.get(id) ?? id,
    ),
    firstSeenAt: topic.firstSeenAt,
  }))

  const topN = options.topN ?? ranking.config.digest.top_n
  const timezone = options.timezone ?? ranking.config.digest.timezone

  const headlines: DigestHeadline[] = listHeadlinesBySource(database, { perSource: 1 }).map(
    (row) => ({
      title: row.title,
      url: row.url,
      sourceName: row.sourceName,
      sourceId: row.sourceId,
      rankInSource: row.rankInSource,
    }),
  )

  const markdown = renderDigestMarkdown({
    window,
    startedAt,
    endedAt: now,
    timezone,
    topN,
    entries,
    headlines,
    ...(options.commentary === undefined ? {} : { commentary: options.commentary }),
  })

  const topicIds = topics.slice(0, topN).map((topic) => topic.id)

  try {
    const digestId = saveDigest(database, {
      window,
      startedAt,
      endedAt: now,
      markdown,
      topicIds,
    })

    return ok({ digestId, markdown, topicCount: topicIds.length, startedAt, endedAt: now })
  } catch (error) {
    return err('digest_failed', error instanceof Error ? error.message : String(error))
  }
}

export interface PushChannel {
  readonly name: string
  readonly url: string
  readonly headers: Readonly<Record<string, string>>

  readonly kind?: 'webhook' | 'email'

  readonly secret?: string

  readonly maxAttempts?: number

  readonly from?: string
  readonly to?: string
  readonly subjectPrefix?: string
}

export function resolvePushChannels(
  channels: {
    readonly webhook?: string
    readonly webhooks?: readonly {
      readonly name: string
      readonly url: string
      readonly headers?: Readonly<Record<string, string>>
      readonly secret?: string
      readonly max_attempts?: number
    }[]
    readonly email?: {
      readonly endpoint: string
      readonly api_key: string
      readonly from: string
      readonly to: string
      readonly subject_prefix: string
    }
  },
): PushChannel[] {
  const resolved: PushChannel[] = []

  if (channels.webhook !== undefined && channels.webhook !== '') {
    resolved.push({ name: 'webhook', url: channels.webhook, headers: {}, secret: '', maxAttempts: 3 })
  }
  for (const channel of channels.webhooks ?? []) {
    resolved.push({
      name: channel.name,
      url: channel.url,
      headers: channel.headers ?? {},
      secret: channel.secret ?? '',
      maxAttempts: channel.max_attempts ?? 3,
    })
  }

  const email = channels.email
  if (email !== undefined && email.endpoint !== '' && email.from !== '' && email.to !== '') {
    resolved.push({
      kind: 'email',
      name: 'email',
      url: email.endpoint,
      headers: email.api_key === '' ? {} : { authorization: 'Bearer ' + email.api_key },
      from: email.from,
      to: email.to,
      subjectPrefix: email.subject_prefix,
    })
  }

  const seen = new Set<string>()
  return resolved.filter((channel) => {
    if (seen.has(channel.url)) return false
    seen.add(channel.url)
    return true
  })
}

export async function pushDigestToChannels(
  channels: readonly PushChannel[],
  markdown: string,
): Promise<DigestPushResult[]> {

  const bodyFor = (channel: PushChannel): string =>
    channel.kind === 'email'
      ? JSON.stringify({
          from: channel.from ?? '',
          to: channel.to ?? '',
          subject: channel.subjectPrefix ?? '',
          text: markdown,
        })
      : JSON.stringify({ text: markdown })

  return await Promise.all(
    channels.map(async (channel) => {
      const body = bodyFor(channel)
      const safe = await resolveSafeUrl(channel.url)
      if (!safe.ok) {
        return { channel: channel.name, ok: false, attempts: 0, message: '推送地址不合法：' + safe.detail }
      }
      const endpointUrl = safe.url.toString()

      const maxAttempts = Math.min(Math.max(channel.maxAttempts ?? 3, 1), 5)
      let lastMessage = ''
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const headers: Record<string, string> = {
            'content-type': 'application/json',
            ...channel.headers,
          }
          if (channel.secret !== undefined && channel.secret !== '') {
            headers['x-hotlens-signature'] = 'sha256=' + createHmac('sha256', channel.secret).update(body).digest('hex')
          }
          const response = await fetch(endpointUrl, {
            method: 'POST',
            headers,
            body,
            signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
          })

          if (response.ok) {
            return {
              channel: channel.name,
              ok: true,
              attempts: attempt,
              message: '已推送（HTTP ' + String(response.status) + (attempt > 1 ? '，第 ' + String(attempt) + ' 次尝试' : '') + '）',
            }
          }
          lastMessage = '推送被拒绝（HTTP ' + String(response.status) + '）'

          if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            return { channel: channel.name, ok: false, attempts: attempt, message: lastMessage }
          }
        } catch (error) {
          lastMessage = error instanceof Error ? error.message : String(error)
        }
        if (attempt < maxAttempts) {
          await new Promise<void>((resolve) => setTimeout(resolve, 250 * attempt))
        }
      }
      return {
        channel: channel.name,
        ok: false,
        attempts: maxAttempts,
        message: lastMessage + '（尝试 ' + String(maxAttempts) + ' 次后丢弃）',
      }
    }),
  )
}

export function emailChannelNotice(email: {
  readonly endpoint: string
  readonly from: string
  readonly to: string
}): string | null {
  if (email.endpoint === '') return null
  if (email.from === '' || email.to === '') {
    return '邮件通道配置不完整：endpoint 已填，但 from 与 to 缺一不可（当前不会推送）。'
  }
  return null
}

export async function pushDigest(
  webhookUrl: string,
  markdown: string,
): Promise<DigestPushResult[]> {
  if (webhookUrl === '') {
    return []
  }
  return await pushDigestToChannels([{ name: 'webhook', url: webhookUrl, headers: {} }], markdown)
}
