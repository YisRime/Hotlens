import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

import { RankingConfigSchema, err, ok, type RankingConfig, type Result } from '@hotlens/util'
import { findWorkspaceRoot } from '@hotlens/database'

import { resolveUserPath } from './paths'

const RANKING_RELATIVE_PATH = 'config/ranking.yaml'

export const DEFAULT_RANKING_CONFIG: RankingConfig = RankingConfigSchema.parse({
  ranking: {
    weights: { heat: 0.35, freshness: 0.25, personal: 0.25, source_weight: 0.15 },
    freshness_halflife_hours: 6,
    penalty: { clickbait: 0.3, no_summary: 0.05 },
  },
  filters: [
    { kind: 'boost', term: 'AI', weight: 1 },
    { kind: 'boost', term: '开源', weight: 0.8 },
    { kind: 'mute', term: '娱乐圈', weight: 1 },
  ],
  dedupe: {
    similarity_threshold: 8,
    edit_distance_threshold: 4,
    containment_threshold: 0.5,
    min_shared_entities: 2,
  },
})

export interface RankingConfigLoad {
  readonly config: RankingConfig

  readonly fallbackReason: string | null
}

export function loadRankingConfig(explicitPath?: string): RankingConfigLoad {
  const here = dirname(fileURLToPath(import.meta.url))

  const path =
    explicitPath === undefined
      ? join(findWorkspaceRoot(here), RANKING_RELATIVE_PATH)
      : resolveUserPath(explicitPath)

  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    return {
      config: DEFAULT_RANKING_CONFIG,
      fallbackReason: '读不到 ' + path + '：' + (error instanceof Error ? error.message : String(error)),
    }
  }

  let parsed: unknown
  try {
    parsed = parse(text)
  } catch (error) {
    return {
      config: DEFAULT_RANKING_CONFIG,
      fallbackReason: 'YAML 解析失败：' + (error instanceof Error ? error.message : String(error)),
    }
  }

  const validated = RankingConfigSchema.safeParse(parsed)
  if (!validated.success) {
    return {
      config: DEFAULT_RANKING_CONFIG,
      fallbackReason:
        'ranking.yaml 不符合 schema：' +
        validated.error.issues.map((issue) => issue.path.join('.')).join('; '),
    }
  }

  return { config: validated.data, fallbackReason: null }
}

export function validateRankingConfig(input: unknown): Result<RankingConfig, 'parse_error'> {
  const validated = RankingConfigSchema.safeParse(input)
  return validated.success
    ? ok(validated.data)
    : err('parse_error', validated.error.issues.map((issue) => issue.path.join('.')).join('; '))
}
