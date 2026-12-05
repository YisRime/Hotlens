import { err, ok, type RawItem } from '@hotlens/util'

import { fetchJson } from '../fetcher'
import { parseDateToUnixSeconds, truncateSummary } from '../text'
import type { SourceAdapter } from '../types'
import { toItem } from './shared'

const DEFAULT_LOOKBACK_DAYS = 7

const DEFAULT_LIMIT = 30

interface NvdResponse {
  readonly vulnerabilities?: readonly {
    readonly cve?: {
      readonly id?: unknown
      readonly published?: unknown
      readonly descriptions?: readonly { readonly lang?: unknown; readonly value?: unknown }[]
      readonly metrics?: Record<string, readonly { readonly cvssData?: Record<string, unknown> }[]>
    }
  }[]
}

function extractCvss(metrics: Record<string, unknown> | undefined): {
  score?: number
  severity?: string
} {
  if (metrics === undefined) return {}

  for (const key of ['cvssMetricV31', 'cvssMetricV30', 'cvssMetricV40', 'cvssMetricV2']) {
    const list = metrics[key]
    if (!Array.isArray(list) || list.length === 0) continue
    const data = (list[0] as { cvssData?: Record<string, unknown> }).cvssData
    if (data === undefined) continue

    const score = data['baseScore']
    const severity = data['baseSeverity']
    return {
      score: typeof score === 'number' ? score : undefined,
      severity: typeof severity === 'string' ? severity : undefined,
    }
  }
  return {}
}

export function parseNvdResponse(sourceId: string, payload: unknown): RawItem[] {
  if (typeof payload !== 'object' || payload === null) return []
  const response = payload as NvdResponse

  const vulnerabilities = response.vulnerabilities
  if (vulnerabilities === undefined || vulnerabilities.length === 0) return []

  const raws: RawItem[] = []

  for (const entry of vulnerabilities) {

    const cve = entry?.cve
    if (cve === undefined || cve === null) continue
    if (typeof cve.id !== 'string' || cve.id === '') continue

    const descriptions = cve.descriptions ?? []
    const english = descriptions.find((item) => item.lang === 'en')?.value
    const description = typeof english === 'string' ? english : ''

    const { score, severity } = extractCvss(cve.metrics)

    raws.push({
      sourceId,
      externalId: cve.id,

      title:
        (severity === undefined ? '' : '[' + severity + '] ') +
        cve.id +

        (description === '' ? '' : ' ' + description.slice(0, 90)),
      url: 'https://nvd.nist.gov/vuln/detail/' + cve.id,
      summary: description === '' ? undefined : truncateSummary(description),
      publishedAt:
        typeof cve.published === 'string' ? parseDateToUnixSeconds(cve.published) : undefined,
      metrics: { heat: score, rank: raws.length + 1 },
      tags: severity === undefined ? ['security'] : ['security', severity],
    })
  }

  return raws
}

export const nvdCveAdapter: SourceAdapter = {
  id: 'nvd-cve',
  kind: 'api',

  async fetch(ctx) {
    const lookbackDays =
      typeof ctx.config['lookback_days'] === 'number'
        ? ctx.config['lookback_days']
        : DEFAULT_LOOKBACK_DAYS
    const limit =
      typeof ctx.config['limit'] === 'number' ? ctx.config['limit'] : DEFAULT_LIMIT

    const end = new Date(ctx.now * 1000)
    const start = new Date(ctx.now * 1000 - lookbackDays * 24 * 3600 * 1000)

    const url =
      ctx.url +
      '?pubStartDate=' + start.toISOString().slice(0, 23) +
      '&pubEndDate=' + end.toISOString().slice(0, 23) +
      '&resultsPerPage=' + String(limit)

    const payload = await fetchJson<unknown>(url, {
      userAgent: ctx.userAgent,
      timeoutMs: ctx.timeoutMs,
    })
    if (!payload.ok) {
      return err(payload.code, payload.message)
    }

    const raws = parseNvdResponse(ctx.sourceId, payload.data)
    if (raws.length === 0) {
      return err('empty', '时间窗内没有新增 CVE')
    }
    return ok(raws)
  },

  normalize(raw, ctx) {
    return toItem(raw, ctx)
  },
}
