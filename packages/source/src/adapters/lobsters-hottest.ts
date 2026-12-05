import { err, ok, type RawItem } from '@hotlens/util'

import { fetchJson } from '../fetcher'
import { parseDateToUnixSeconds, stripHtml, truncateSummary } from '../text'
import type { SourceAdapter } from '../types'
import { toItem } from './shared'

interface LobstersStory {
  readonly short_id?: unknown
  readonly title?: unknown
  readonly url?: unknown
  readonly comments_url?: unknown
  readonly score?: unknown
  readonly comment_count?: unknown
  readonly created_at?: unknown
  readonly description?: unknown
  readonly tags?: unknown
}

function storyUrl(story: LobstersStory): string | undefined {
  if (typeof story.url === 'string' && story.url !== '') return story.url
  if (typeof story.comments_url === 'string' && story.comments_url !== '') return story.comments_url
  if (typeof story.short_id === 'string') return 'https://lobste.rs/s/' + story.short_id
  return undefined
}

export function parseLobstersStories(sourceId: string, stories: readonly unknown[]): RawItem[] {
  const raws: RawItem[] = []

  for (const entry of stories) {
    if (typeof entry !== 'object' || entry === null) continue
    const story = entry as LobstersStory
    if (typeof story.title !== 'string' || story.title === '') continue

    const url = storyUrl(story)
    if (url === undefined) continue

    raws.push({
      sourceId,
      externalId:
        typeof story.short_id === 'string' ? story.short_id : url,
      title: story.title,
      url,
      summary:
        typeof story.description === 'string' && story.description !== ''
          ? truncateSummary(stripHtml(story.description))
          : undefined,
      publishedAt:
        typeof story.created_at === 'string'
          ? parseDateToUnixSeconds(story.created_at)
          : undefined,
      metrics: {
        heat: typeof story.score === 'number' ? story.score : undefined,
        comments: typeof story.comment_count === 'number' ? story.comment_count : undefined,
        rank: raws.length + 1,
      },
      tags:
        Array.isArray(story.tags)
          ? story.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 10)
          : undefined,
    })
  }

  return raws
}

export const lobstersHottestAdapter: SourceAdapter = {
  id: 'lobsters-hottest',
  kind: 'api',

  async fetch(ctx) {
    const payload = await fetchJson<unknown>(ctx.url, {
      userAgent: ctx.userAgent,
      timeoutMs: ctx.timeoutMs,
    })
    if (!payload.ok) {
      return err(payload.code, payload.message)
    }
    if (!Array.isArray(payload.data)) {
      return err('parse_error', 'hottest.json 响应不是数组')
    }

    const raws = parseLobstersStories(ctx.sourceId, payload.data)
    if (raws.length === 0) {
      return err('empty', '数组里没有可用的 story')
    }
    return ok(raws)
  },

  normalize(raw, ctx) {
    return toItem(raw, ctx)
  },
}
