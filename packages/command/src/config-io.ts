import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

import {
  ConfigBundleSchema,
  err,
  ok,
  type ConfigBundle,
  type FilterKind,
  type Result,
} from '@hotlens/util'
import { findWorkspaceRoot, type HotlensDatabase } from '@hotlens/database'

import { loadRankingConfig } from './config'
import { collectFilters } from './filters'


export const DEFAULT_EXPORT_NAME = 'hotlens-config.yaml'


export type ConfigIoErrorCode = 'read_error' | 'parse_error' | 'invalid_bundle' | 'write_error'


export interface ImportResult {
  readonly rankingPath: string
  readonly filterCount: number
}


export function collectBundle(database: HotlensDatabase, now: number): ConfigBundle {
  const loaded = loadRankingConfig()

  return {
    version: 1,
    exported_at: now,
    config: {
      ...loaded.config,
      filters: collectFilters(database).map((view) => ({
        kind: view.kind as FilterKind,
        term: view.term,
        weight: view.weight,
      })),
    },
  }
}


export function renderBundleYaml(bundle: ConfigBundle): string {
  const header = [
    '# HotLens 个人化配置',
    '#',
    '# 由 hotlens config export 生成，可用 hotlens config import 导入。',
    '# 这份文件可以进 git、可以分享给别人、可以作为备份。',
    '#',
    '# 注意：导入会「整体替换」filters 表与 config/ranking.yaml，不是合并。',
    '# 想保留现有规则请先导出一份。',
    '',
  ].join('\n')

  return header + stringifyYaml(bundle, { lineWidth: 0 })
}


export function exportBundle(
  database: HotlensDatabase,
  options: { out?: string; now: number },
): Result<string, ConfigIoErrorCode> {
  const root = findWorkspaceRoot(process.cwd())
  const path = options.out ?? join(root, DEFAULT_EXPORT_NAME)

  try {
    writeFileSync(path, renderBundleYaml(collectBundle(database, options.now)), 'utf8')
    return ok(path)
  } catch (error) {
    return err('write_error', '写入失败: ' + (error instanceof Error ? error.message : String(error)))
  }
}


export function parseBundle(text: string): Result<ConfigBundle, ConfigIoErrorCode> {
  let raw: unknown
  try {
    raw = parseYaml(text)
  } catch (error) {
    return err(
      'parse_error',
      'YAML 解析失败: ' + (error instanceof Error ? error.message : String(error)),
    )
  }

  const parsed = ConfigBundleSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue === undefined ? '' : issue.path.join('.') + ': '
    const why = issue === undefined ? '结构不符合预期' : issue.message
    return err('invalid_bundle', '配置包不合法（' + where + why + '）')
  }

  return ok(parsed.data)
}


export function readBundle(path: string): Result<ConfigBundle, ConfigIoErrorCode> {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    return err(
      'read_error',
      '读不到文件 ' + path + ': ' + (error instanceof Error ? error.message : String(error)),
    )
  }
  return parseBundle(text)
}


export function applyBundle(
  database: HotlensDatabase,
  bundle: ConfigBundle,
  options: { rankingPath?: string } = {},
): Result<ImportResult, ConfigIoErrorCode> {

  const root = findWorkspaceRoot(process.cwd())
  const rankingPath = options.rankingPath ?? join(root, 'config', 'ranking.yaml')

  try {
    mkdirSync(dirname(rankingPath), { recursive: true })
    writeFileSync(rankingPath, renderRankingYaml(bundle), 'utf8')
  } catch (error) {
    return err(
      'write_error',
      '写入 ranking.yaml 失败: ' + (error instanceof Error ? error.message : String(error)),
    )
  }

  database.sqlite.prepare('DELETE FROM filters').run()
  const insert = database.sqlite.prepare(
    'INSERT INTO filters (kind, term, weight, enabled) VALUES (?, ?, ?, 1)',
  )
  for (const filter of bundle.config.filters) {
    insert.run(filter.kind, filter.term, filter.weight)
  }

  return ok({ rankingPath, filterCount: bundle.config.filters.length })
}


function renderRankingYaml(bundle: ConfigBundle): string {
  const { filters: _dropped, ...withoutFilters } = bundle.config
  const header = [
    '# HotLens 排序与去重配置',
    '#',
    '# 由 hotlens config import 写入。可以手改，改完下一轮抓取生效。',
    '# 过滤规则请用 hotlens filter 命令管理（存在数据库里），',
    '# 不要在这里手写 filters——它会在下次导入时被覆盖。',
    '',
  ].join('\n')

  return header + stringifyYaml(withoutFilters, { lineWidth: 0 })
}
