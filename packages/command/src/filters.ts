import { countFilterHits, previewFilterImpact } from '@hotlens/core'
import { FilterKindSchema, type FilterKind } from '@hotlens/util'

import {
  addFilter,
  countBoardTopics,
  listBoardTopics,
  listEnabledFilters,
  listFilters,
  removeFilter,
  setFilterEnabled,
  setFilterWeight,
  type HotlensDatabase,
} from '@hotlens/database'

import { loadRankingConfig } from './config'
import { printJson } from './output'

interface FilterView {
  readonly source: 'filters 表' | 'ranking.yaml'
  readonly id: number | null
  readonly kind: string
  readonly term: string
  readonly weight: number
  readonly enabled: boolean
}

export function collectFilters(database: HotlensDatabase): FilterView[] {
  const fromTable = listFilters(database).map((row) => ({
    source: 'filters 表' as const,
    id: row.id,
    kind: row.kind,
    term: row.term,
    weight: row.weight,
    enabled: row.enabled,
  }))

  const fromConfig = loadRankingConfig().config.filters.map((filter) => ({
    source: 'ranking.yaml' as const,
    id: null,
    kind: filter.kind,
    term: filter.term,
    weight: filter.weight,
    enabled: true,
  }))

  const merged = new Map<string, FilterView>()
  for (const view of fromConfig) {
    merged.set(view.kind + '\u0000' + view.term, view)
  }
  for (const view of fromTable) {

    merged.set(view.kind + '\u0000' + view.term, view)
  }
  return [...merged.values()]
}

export function printFilterHits(database: HotlensDatabase, json: boolean): number {

  const filters = collectFilters(database)

  const HITS_SCAN_LIMIT = 500
  const topics = listBoardTopics(database, { limit: HITS_SCAN_LIMIT })
  const activeTotal = countBoardTopics(database, 'active')
  const hits = countFilterHits(
    filters.map((filter) => ({
      kind: filter.kind as FilterKind,
      term: filter.term,
      weight: filter.weight,
    })),
    topics.map((topic) => topic.canonicalTitle),
  )

  if (json) {
    printJson(
      filters.map((filter, index) => ({
        id: filter.id,
        source: filter.source,
        kind: filter.kind,
        term: filter.term,
        weight: filter.weight,
        enabled: filter.enabled,
        hits: hits[index]?.hits ?? 0,
      })),
    )
    return 0
  }

  if (filters.length === 0) {
    process.stdout.write('还没有过滤规则。用 hotlens filter add boost|mute 词 添加。\n')
    return 0
  }

  const scope =
    topics.length < activeTotal
      ? '扫描前 ' + String(topics.length) + ' 个活跃话题（共 ' + String(activeTotal) + ' 个）'
      : '当前 ' + String(topics.length) + ' 个活跃话题'
  const lines = ['规则影响面（' + scope + '）：']
  for (const [index, filter] of filters.entries()) {
    const count = hits[index]?.hits ?? 0
    lines.push(
      '  ' +
        (filter.id === null ? '-' : '#' + String(filter.id)).padEnd(5) +
        filter.kind.padEnd(7) +
        filter.term.padEnd(16) +
        ' 命中 ' +
        String(count).padEnd(4) +
        (filter.enabled ? '' : '（已停用）'),
    )
  }
  process.stdout.write(lines.join('\n') + '\n')
  return 0
}

export function printFilters(database: HotlensDatabase): void {
  const views = collectFilters(database)

  if (views.length === 0) {
    process.stdout.write('当前没有任何过滤规则。\n')
    return
  }

  process.stdout.write('共 ' + String(views.length) + ' 条规则：\n')
  for (const view of views) {
    const id = view.id === null ? '  -' : String(view.id).padStart(3)
    const state = view.enabled ? '生效' : '禁用'
    process.stdout.write(
      '  ' +
        id +
        '  ' +
        view.kind.padEnd(12) +
        view.term.padEnd(20) +
        '权重 ' +
        view.weight.toFixed(1).padStart(4) +
        '  ' +
        state +
        '  [' +
        view.source +
        ']\n',
    )
  }

  const tableOnly = views.filter((view) => view.source === 'filters 表')
  if (tableOnly.length > 0) {
    process.stdout.write(
      '\n提示：filters 表里的规则用 “hotlens filter remove ID” 删除；' +
        'ranking.yaml 里的规则改文件（进 git，可 review）。\n',
    )
  }
}

export type FilterAction =
  | { readonly kind: 'list' }
  | {
      readonly kind: 'add'
      readonly filterKind: FilterKind
      readonly term: string
      readonly weight: number
    }
  | {
      readonly kind: 'preview'
      readonly filterKind: FilterKind
      readonly term: string
      readonly weight: number
    }
  | { readonly kind: 'set'; readonly id: number; readonly weight: number }
  | { readonly kind: 'impact'; readonly id: number; readonly weight: number }
  | { readonly kind: 'remove'; readonly id: number }
  | { readonly kind: 'enable'; readonly id: number; readonly enabled: boolean }

export interface FilterParseError {
  readonly error: string
}

export function parseFilterAction(args: readonly string[]): FilterAction | FilterParseError {
  const [sub, ...rest] = args

  if (sub === undefined || sub === 'list') {
    return { kind: 'list' }
  }

  if (sub === 'add') {
    const [kindArg, term, weightArg] = rest
    const parsedKind = FilterKindSchema.safeParse(kindArg)
    if (!parsedKind.success) {
      return { error: '规则类型必须是 boost / mute / source_off / category_off' }
    }
    if (term === undefined || term.trim() === '') {
      return { error: '缺少关键词' }
    }
    const weight = weightArg === undefined ? 1 : Number(weightArg)
    if (!Number.isFinite(weight)) {
      return { error: '权重必须是数字: ' + String(weightArg) }
    }
    return { kind: 'add', filterKind: parsedKind.data, term: term.trim(), weight }
  }

  if (sub === 'preview') {
    const [kindArg, term, weightArg] = rest
    const parsedKind = FilterKindSchema.safeParse(kindArg)
    if (!parsedKind.success) {
      return { error: '规则类型必须是 boost / mute / source_off / category_off' }
    }
    if (term === undefined || term.trim() === '') {
      return { error: '缺少关键词' }
    }
    if (parsedKind.data === 'source_off' || parsedKind.data === 'category_off') {
      return { error: '只有 boost / mute 按标题匹配；source_off / category_off 请用 filter add 后看 /health' }
    }
    const weight = weightArg === undefined ? 1 : Number(weightArg)
    if (!Number.isFinite(weight)) {
      return { error: '权重必须是数字: ' + String(weightArg) }
    }
    return { kind: 'preview', filterKind: parsedKind.data, term: term.trim(), weight }
  }

  if (sub === 'impact') {
    const id = Number(rest[0])
    const weight = Number(rest[1])
    if (!Number.isInteger(id) || id <= 0) {
      return { error: '用法：hotlens filter impact ID 新权重（先用 filter list 查 id）' }
    }
    if (!Number.isFinite(weight)) {
      return { error: '权重必须是数字: ' + String(rest[1]) }
    }
    return { kind: 'impact', id, weight }
  }

  if (sub === 'set') {
    const idArg = rest[0]
    const id = Number(idArg)
    if (!Number.isInteger(id) || id <= 0) {
      return { error: '需要合法的规则 id（先用 hotlens filter list 查看）: ' + String(idArg) }
    }
    const weight = Number(rest[1])
    if (!Number.isFinite(weight)) {
      return { error: '权重必须是数字: ' + String(rest[1]) }
    }
    return { kind: 'set', id, weight }
  }

  if (sub === 'remove' || sub === 'enable' || sub === 'disable') {
    const idArg = rest[0]
    const id = Number(idArg)
    if (!Number.isInteger(id) || id <= 0) {
      return { error: '需要合法的规则 id（先用 hotlens filter list 查看）: ' + String(idArg) }
    }
    if (sub === 'remove') return { kind: 'remove', id }
    return { kind: 'enable', id, enabled: sub === 'enable' }
  }

  return { error: '未知子命令: ' + sub }
}

export function runFilterAction(database: HotlensDatabase, action: FilterAction): number {
  switch (action.kind) {
    case 'list': {
      printFilters(database)
      return 0
    }

    case 'add': {
      const id = addFilter(database, {
        kind: action.filterKind,
        term: action.term,
        weight: action.weight,
      })
      process.stdout.write(
        '已写入规则 #' +
          String(id) +
          '：' +
          action.filterKind +
          ' 「' +
          action.term +
          '」权重 ' +
          action.weight.toFixed(1) +
          '\n',
      )
      const enabled = listEnabledFilters(database).length
      process.stdout.write(
        '下一轮抓取生效（当前 filters 表有 ' + String(enabled) + ' 条生效规则）\n',
      )
      return 0
    }

    case 'preview': {

      const limit = 500
      const topics = listBoardTopics(database, { limit })
      const activeTotal = countBoardTopics(database, 'active')
      const [result] = countFilterHits(
        [{ kind: action.filterKind, term: action.term, weight: action.weight }],
        topics.map((topic) => topic.canonicalTitle),
      )
      const count = result?.hits ?? 0
      const scope =
        topics.length < activeTotal
          ? '扫描前 ' + String(topics.length) + ' 个活跃话题（共 ' + String(activeTotal) + ' 个）'
          : '当前 ' + String(topics.length) + ' 个活跃话题'
      process.stdout.write(
        '预览 ' + action.filterKind + ' 「' + action.term + '」：命中 ' + String(count) + ' 条（' + scope + '）\n',
      )
      const samples = topics
        .filter((topic) => topic.canonicalTitle.toLowerCase().includes(action.term.toLowerCase()))
        .slice(0, 3)
      for (const sample of samples) {
        process.stdout.write('  - ' + sample.canonicalTitle + '\n')
      }
      if (count === 0) process.stdout.write('  （当前话题里没有命中；加入后仍会对后续新话题生效）\n')
      return 0
    }

    case 'impact': {
      const target = listFilters(database).find((filter) => filter.id === action.id)
      if (target === undefined) {
        process.stderr.write('找不到规则 #' + String(action.id) + '（ranking.yaml 的规则没有 id）\n')
        return 1
      }

      const topics = listBoardTopics(database, { limit: 500 }).map((topic) => ({
        id: topic.id,
        title: topic.canonicalTitle,
        score: topic.score,
      }))
      const impact = previewFilterImpact(
        topics,
        { kind: target.kind === 'mute' ? 'mute' : 'boost', term: target.term, weight: target.weight },
        action.weight,
      )
      process.stdout.write(
        '把 #' + String(target.id) + ' ' + target.kind + ' 「' + target.term + '」权重 ' +
          target.weight.toFixed(1) + ' → ' + action.weight.toFixed(1) + '：' +
          '命中 ' + String(impact.affected) + ' 条，' +
          String(impact.topMovers.length === 0 ? '名次不变' : '名次变化 ' + String(impact.topMovers.length) + ' 条') +
          '\n',
      )
      for (const change of impact.topMovers) {
        process.stdout.write(
          '  ' + change.title + '：第 ' + String(change.fromRank) + ' → ' + String(change.toRank) +
            '（' + (change.delta > 0 ? '+' : '') + String(change.delta) + '）\n',
        )
      }
      return 0
    }

    case 'set': {
      if (!setFilterWeight(database, action.id, action.weight)) {
        process.stderr.write('找不到规则 #' + String(action.id) + '（ranking.yaml 的规则请改文件）\n')
        return 1
      }
      process.stdout.write('已把规则 #' + String(action.id) + ' 的权重改为 ' + action.weight.toFixed(1) + '\n')
      return 0
    }

    case 'remove': {
      if (!removeFilter(database, action.id)) {
        process.stderr.write('找不到规则 #' + String(action.id) + '\n')
        return 1
      }
      process.stdout.write('已删除规则 #' + String(action.id) + '\n')
      return 0
    }

    case 'enable': {
      if (!setFilterEnabled(database, action.id, action.enabled)) {
        process.stderr.write('找不到规则 #' + String(action.id) + '\n')
        return 1
      }
      process.stdout.write(
        '已' + (action.enabled ? '启用' : '禁用') + '规则 #' + String(action.id) + '\n',
      )
      return 0
    }
  }
}
