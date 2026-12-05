import { err, ok, type RawItem } from '@hotlens/util'

import { fetchJson, mapLimited } from '../fetcher'
import { parseDateToUnixSeconds, truncateSummary } from '../text'
import type { SourceAdapter } from '../types'
import { toItem } from './shared'

export const DEFAULT_RELEASE_REPOS: readonly string[] = [
  'vercel/next.js',
  'nodejs/node',
  'microsoft/vscode',
]

const RELEASES_PER_REPO = 5

const SOURCE_CONCURRENCY = 3

interface GithubRelease {
  readonly tag_name?: unknown
  readonly name?: unknown
  readonly html_url?: unknown
  readonly published_at?: unknown
  readonly body?: unknown
  readonly prerelease?: unknown
  readonly draft?: unknown
}

export function parseGithubReleases(
  sourceId: string,
  repo: string,
  releases: readonly unknown[],
): RawItem[] {
  const raws: RawItem[] = []

  for (const entry of releases) {
    if (typeof entry !== 'object' || entry === null) continue
    const release = entry as GithubRelease

    if (release.draft === true) continue
    if (typeof release.tag_name !== 'string' || release.tag_name === '') continue
    if (typeof release.html_url !== 'string' || release.html_url === '') continue

    const isPrerelease = release.prerelease === true
    const name = typeof release.name === 'string' && release.name !== '' ? release.name : release.tag_name

    raws.push({
      sourceId,
      externalId: repo + '@' + release.tag_name,
      title: repo + ' ' + name + (isPrerelease ? '（预发布）' : ''),
      url: release.html_url,
      summary: typeof release.body === 'string' && release.body !== '' ? truncateSummary(release.body) : undefined,
      publishedAt:
        typeof release.published_at === 'string'
          ? parseDateToUnixSeconds(release.published_at)
          : undefined,
      tags: isPrerelease ? ['release', 'prerelease'] : ['release'],
    })
  }

  return raws
}

export const githubReleasesAdapter: SourceAdapter = {
  id: 'github-releases',
  kind: 'api',

  async fetch(ctx) {
    const configured = ctx.config['repos']
    const repos = Array.isArray(configured)
      ? configured.filter((repo): repo is string => typeof repo === 'string' && repo !== '')
      : DEFAULT_RELEASE_REPOS

    if (repos.length === 0) {
      return err('empty', 'config.repos 为空')
    }

    const base =
      typeof ctx.config['api_base'] === 'string'
        ? ctx.config['api_base']
        : 'https://api.github.com'

    const perRepo = await mapLimited(repos, SOURCE_CONCURRENCY, async (repo) => {
      const url = base + '/repos/' + repo + '/releases?per_page=' + String(RELEASES_PER_REPO)
      const payload = await fetchJson<unknown>(url, {
        userAgent: ctx.userAgent,
        timeoutMs: ctx.timeoutMs,
      })
      if (!payload.ok || !Array.isArray(payload.data)) return [] as RawItem[]
      return parseGithubReleases(ctx.sourceId, repo, payload.data)
    })

    const raws = perRepo.flat()
    if (raws.length === 0) {
      return err('empty', '这些仓库最近没有 release')
    }

    raws.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
    return ok(raws)
  },

  normalize(raw, ctx) {
    return toItem(raw, ctx)
  },
}
