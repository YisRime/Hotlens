import { readFileSync, writeFileSync } from 'node:fs'

import { assessGrayZone, applyAiVerdict, evaluatePairs, isSameTitle, type LabeledPair } from '@hotlens/core'

import { pairKey, reviewPair, type ReplayRecord } from './ai/dedupe'
import type { AiProvider } from './ai/provider'

export interface DedupeAiOptions {
  readonly json: boolean
  readonly aiEnabled: boolean
  readonly maxPairs: number
  readonly replayFile?: string
}

function loadPairs(path: string): LabeledPair[] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => {
      const parsed = JSON.parse(line) as { a?: unknown; b?: unknown; same?: unknown }
      if (typeof parsed.a !== 'string' || typeof parsed.b !== 'string' || typeof parsed.same !== 'boolean') {
        throw new Error('评测集行格式不对: ' + line.slice(0, 80))
      }
      return { a: parsed.a, b: parsed.b, same: parsed.same }
    })
}

export async function runDedupeAi(
  options: DedupeAiOptions,
  provider: AiProvider | null,
): Promise<number> {
  const gold = loadPairs('fixtures/dedup-gold.jsonl')
  const challenge = loadPairs('fixtures/dedup-gold-2.jsonl')
  const rulesGold = evaluatePairs(gold, isSameTitle)
  const rulesChallenge = evaluatePairs(challenge, isSameTitle)

  const records: ReplayRecord[] = []
  if (options.aiEnabled && provider !== null) {
    for (const pair of challenge) {
      if (records.length >= options.maxPairs) break
      if (!isSameTitle(pair.a, pair.b)) continue
      const zone = assessGrayZone(pair.a, pair.b)
      if (!zone.eligible) continue
      const review = await reviewPair(pair.a, pair.b, provider)
      if (review.verdict === undefined) continue
      records.push({ a: pair.a, b: pair.b, ruleSame: true, verdict: review.verdict })
    }
  }

  const vetoed = new Set(
    records
      .filter((record) => applyAiVerdict(record.ruleSame, record.verdict).vetoed)
      .map((record) => pairKey(record.a, record.b)),
  )
  const aiChallenge = evaluatePairs(challenge, (a, b) => {
    const rule = isSameTitle(a, b)
    return rule && !vetoed.has(pairKey(a, b))
  })

  if (options.replayFile !== undefined && records.length > 0) {
    writeFileSync(options.replayFile, records.map((record) => JSON.stringify(record)).join('\n') + '\n', 'utf8')
  }

  const passed = rulesGold.precision >= 0.9 && rulesGold.recall >= 0.85 && rulesChallenge.precision >= 0.9 && rulesChallenge.recall >= 0.5
  if (options.json) {
    process.stdout.write(
      JSON.stringify({
        gold: { precision: rulesGold.precision, recall: rulesGold.recall },
        challenge: { precision: rulesChallenge.precision, recall: rulesChallenge.recall },
        ai: { enabled: options.aiEnabled, reviewed: records.length, vetoed: vetoed.size, after: { precision: aiChallenge.precision, recall: aiChallenge.recall } },
        replayFile: options.replayFile ?? null,
        passed,
      }) + '\n',
    )
  } else {
    process.stdout.write(
      '规则基线：金标准 P ' + (rulesGold.precision * 100).toFixed(2) + '% / R ' + (rulesGold.recall * 100).toFixed(2) +
        '；挑战集 P ' + (rulesChallenge.precision * 100).toFixed(2) + '% / R ' + (rulesChallenge.recall * 100).toFixed(2) + '%\n',
    )
    process.stdout.write(
      options.aiEnabled
        ? 'AI 去重复核：复核 ' + String(records.length) + ' 对，否决 ' + String(vetoed.size) + ' 对\n'
        : 'AI 去重复核：关闭（默认）；结果与规则版一致\n',
    )
    if (options.replayFile !== undefined && records.length > 0) {
      process.stdout.write('回放已写入：' + options.replayFile + '\n')
    }
  }
  return passed ? 0 : 1
}
