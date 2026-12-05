import type { FilterDeclaration } from '@hotlens/util'

export const MAX_FILTER_RULES = 200

export const MAX_FILTER_TERM_LENGTH = 64

export interface CompiledFilterRule {
  readonly kind: 'boost' | 'mute'
  readonly term: string
  readonly needle: string
  readonly weight: number
}

export interface RejectedFilter {
  readonly kind: string
  readonly term: string
  readonly reason: string
}

export interface CompiledFilters {
  readonly rules: readonly CompiledFilterRule[]
  readonly rejected: readonly RejectedFilter[]
}

export function compileFilters(filters: readonly FilterDeclaration[]): CompiledFilters {
  const rules: CompiledFilterRule[] = []
  const rejected: RejectedFilter[] = []

  for (const filter of filters) {
    const term = filter.term.trim()
    if (filter.kind !== 'boost' && filter.kind !== 'mute') {
      rejected.push({ kind: filter.kind, term, reason: '不是标题规则（source_off/category_off 在筛选层处理）' })
      continue
    }
    if (term === '') {
      rejected.push({ kind: filter.kind, term, reason: '关键词为空' })
      continue
    }
    if (term.length > MAX_FILTER_TERM_LENGTH) {
      rejected.push({ kind: filter.kind, term, reason: '关键词超过 ' + String(MAX_FILTER_TERM_LENGTH) + ' 字' })
      continue
    }
    const weight = filter.weight ?? 1
    if (!Number.isFinite(weight)) {
      rejected.push({ kind: filter.kind, term, reason: '权重不是有限数字' })
      continue
    }
    if (rules.length >= MAX_FILTER_RULES) {
      rejected.push({ kind: filter.kind, term, reason: '规则数超过 ' + String(MAX_FILTER_RULES) + ' 条' })
      continue
    }
    rules.push({ kind: filter.kind, term, needle: term.toLowerCase(), weight })
  }

  return { rules, rejected }
}

export function scoreCompiledFilters(
  rules: readonly CompiledFilterRule[],
  title: string,
): { readonly delta: number; readonly matched: readonly string[] } {
  const haystack = title.toLowerCase()
  let delta = 0
  const matched: string[] = []
  for (const rule of rules) {
    if (!haystack.includes(rule.needle)) continue
    matched.push(rule.kind + ':' + rule.term)
    delta += rule.kind === 'boost' ? rule.weight : -rule.weight
  }
  return { delta, matched }
}
