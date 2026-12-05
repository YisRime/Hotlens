export interface ScoreWeights {
  readonly heat: number
  readonly freshness: number
  readonly personal: number
  readonly sourceWeight: number
}

export interface StoredScoreBreakdown {

  readonly heatNorm: number
  readonly heat: number
  readonly freshness: number
  readonly personal: number
  readonly sourceWeight: number
  readonly penalty: number

  readonly matchedFilters: readonly string[]

  readonly weights: ScoreWeights | null
}

export function parseScoreBreakdown(raw: string | null): StoredScoreBreakdown | null {
  if (raw === null || raw === '') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const parts = (parsed as { breakdown?: unknown }).breakdown
  if (typeof parts !== 'object' || parts === null) return null
  const read = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : 0
  const record = parts as Record<string, unknown>

  const filters = (parsed as { matchedFilters?: unknown }).matchedFilters

  const rawWeights = (parsed as { weights?: unknown }).weights
  let weights: ScoreWeights | null = null
  if (typeof rawWeights === 'object' && rawWeights !== null) {
    const w = rawWeights as Record<string, unknown>
    const values = [w.heat, w.freshness, w.personal, w.source_weight]
    if (values.every((value) => typeof value === 'number' && Number.isFinite(value))) {
      weights = {
        heat: w.heat as number,
        freshness: w.freshness as number,
        personal: w.personal as number,
        sourceWeight: w.source_weight as number,
      }
    }
  }
  return {
    heatNorm: read(record.heatNorm),
    heat: read(record.heat),
    freshness: read(record.freshness),
    personal: read(record.personal),
    sourceWeight: read(record.sourceWeight),
    penalty: read(record.penalty),
    matchedFilters: Array.isArray(filters)
      ? filters.filter((value): value is string => typeof value === 'string')
      : [],
    weights,
  }
}
