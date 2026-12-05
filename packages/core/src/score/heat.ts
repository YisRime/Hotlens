import type { ItemMetrics } from '@hotlens/util'

const HEAT_UNITS: Readonly<Record<string, number>> = {
  千: 1_000,
  万: 10_000,
  亿: 100_000_000,
  k: 1_000,
  K: 1_000,
  m: 1_000_000,
  M: 1_000_000,
  b: 1_000_000_000,
  B: 1_000_000_000,
  w: 10_000,
  W: 10_000,
}

const TRAILING_UNITS = /(热度|播放|评论|点赞|赞|人|次)$/

export function parseHeatCount(value: string | number): number | undefined {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return undefined
    return Math.round(value)
  }

  const compact = value
    .trim()
    .replace(/[,\s]/g, '')
    .replace(/\+$/, '')
    .replace(TRAILING_UNITS, '')
  const match = /^(\d+(?:\.\d+)?)([千万元亿kKmMbBwW])?$/.exec(compact)
  if (match === null) return undefined

  const amount = Number(match[1])
  const unit = match[2]
  const multiplier = unit === undefined ? 1 : (HEAT_UNITS[unit] ?? 1)
  const result = amount * multiplier
  if (!Number.isFinite(result) || result < 0) return undefined
  return Math.round(result)
}

export const HEAT_CONFIDENCE_FULL_SAMPLE = 5

export function heatConfidence(sampleSize: number): number {
  if (!Number.isFinite(sampleSize) || sampleSize <= 0) return 0
  return Math.min(1, sampleSize / HEAT_CONFIDENCE_FULL_SAMPLE)
}

function percentile95(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1)
  return sorted[index] ?? 0
}

export interface HeatNormalizable {
  readonly sourceId: string
  readonly metrics?: ItemMetrics
}

export function normalizeHeat<T extends HeatNormalizable>(items: readonly T[]): T[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    if (item.metrics?.heat === undefined && item.metrics?.rank === undefined) continue
    const group = groups.get(item.sourceId)
    if (group === undefined) groups.set(item.sourceId, [item])
    else group.push(item)
  }

  const normalized = new Map<T, number>()
  for (const group of groups.values()) {

    const hasRank = group.some((item) => item.metrics?.rank !== undefined)
    if (hasRank) {
      const ordered = [...group].sort((a, b) => {
        const rankA = a.metrics?.rank ?? Number.POSITIVE_INFINITY
        const rankB = b.metrics?.rank ?? Number.POSITIVE_INFINITY
        if (rankA !== rankB) return rankA - rankB
        const heatA = a.metrics?.heat ?? Number.NEGATIVE_INFINITY
        const heatB = b.metrics?.heat ?? Number.NEGATIVE_INFINITY
        return heatB - heatA
      })
      const total = ordered.length
      const confidence = heatConfidence(total)
      ordered.forEach((item, index) => {

        normalized.set(item, Math.max(0, 1 - index / total) * confidence)
      })
      continue
    }

    const heats = group
      .map((item) => item.metrics?.heat)
      .filter((heat): heat is number => heat !== undefined)
    const denominator = heats.length < 20 ? Math.max(...heats) : percentile95(heats)
    const confidence = heatConfidence(group.length)
    if (denominator <= 0) {
      for (const item of group) {
        if (item.metrics?.heat !== undefined) normalized.set(item, 0)
      }
      continue
    }
    for (const item of group) {
      const heat = item.metrics?.heat
      if (heat === undefined) continue
      normalized.set(item, Math.min(1, heat / denominator) * confidence)
    }
  }

  return items.map((item) => {
    const heatNorm = normalized.get(item)
    if (heatNorm === undefined) return item
    return { ...item, metrics: { ...item.metrics, heatNorm } }
  })
}
