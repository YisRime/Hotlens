export interface LabeledPair {
  readonly a: string
  readonly b: string
  readonly same: boolean
  readonly lang?: string
  readonly topic?: string
  readonly tag?: string
  readonly source?: string
}

export interface PairMiss {
  readonly pair: LabeledPair
  readonly kind: 'false_positive' | 'false_negative'
}

export interface EvaluationReport {
  readonly total: number
  readonly sameCount: number
  readonly diffCount: number
  readonly truePositive: number
  readonly falsePositive: number
  readonly trueNegative: number
  readonly falseNegative: number
  readonly precision: number
  readonly recall: number
  readonly misses: readonly PairMiss[]
}

export type PairPredictor = (a: string, b: string) => boolean

export interface EvaluationGate {
  readonly precision: number
  readonly recall: number
}

export function meetsEvaluationGate(report: EvaluationReport, gate: EvaluationGate): boolean {
  return report.precision >= gate.precision && report.recall >= gate.recall
}

export function evaluatePairs(
  pairs: readonly LabeledPair[],
  predict: PairPredictor,
): EvaluationReport {
  let truePositive = 0
  let falsePositive = 0
  let trueNegative = 0
  let falseNegative = 0
  const misses: PairMiss[] = []

  for (const pair of pairs) {
    const predicted = predict(pair.a, pair.b)
    if (predicted && pair.same) truePositive += 1
    else if (predicted) {
      falsePositive += 1
      misses.push({ pair, kind: 'false_positive' })
    } else if (pair.same) {
      falseNegative += 1
      misses.push({ pair, kind: 'false_negative' })
    } else trueNegative += 1
  }

  return {
    total: pairs.length,
    sameCount: truePositive + falseNegative,
    diffCount: trueNegative + falsePositive,
    truePositive,
    falsePositive,
    trueNegative,
    falseNegative,
    precision: truePositive + falsePositive === 0 ? 1 : truePositive / (truePositive + falsePositive),
    recall: truePositive + falseNegative === 0 ? 1 : truePositive / (truePositive + falseNegative),
    misses,
  }
}

export function groupPairs(
  pairs: readonly LabeledPair[],
  key: (pair: LabeledPair) => string | undefined,
): Map<string, LabeledPair[]> {
  const groups = new Map<string, LabeledPair[]>()
  for (const pair of pairs) {
    const name = key(pair)
    if (name === undefined || name === '') continue
    const bucket = groups.get(name)
    if (bucket === undefined) groups.set(name, [pair])
    else bucket.push(pair)
  }
  return groups
}

export function evaluateGroups(
  pairs: readonly LabeledPair[],
  predict: PairPredictor,
  key: (pair: LabeledPair) => string | undefined,
): Map<string, EvaluationReport> {
  const reports = new Map<string, EvaluationReport>()
  for (const [name, group] of groupPairs(pairs, key)) {
    reports.set(name, evaluatePairs(group, predict))
  }
  return reports
}

export function formatPercent(value: number): string {
  return (value * 100).toFixed(2) + '%'
}
