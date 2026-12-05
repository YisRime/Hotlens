import { parseTimeRange, type TimeRange } from '../time-range'

export const SEARCH_TERM_MAX_LENGTH = 64

export const SEARCH_QUERY_MAX_LENGTH = 400

export const SEARCH_LIMIT_MAX = 200

export type SearchSort = 'relevance' | 'time'

export interface SearchQuery {
  readonly term: string
  readonly tag?: string
  readonly source?: string
  readonly category?: string
  readonly range: TimeRange | null
  readonly sort: SearchSort
  readonly limit: number
  readonly offset: number
}

export type SearchQueryErrorCode =
  | 'query_too_long'
  | 'term_too_long'
  | 'invalid_utf8'
  | 'bad_range'
  | 'bad_sort'
  | 'bad_limit'
  | 'bad_offset'

export type SearchQueryResult =
  | { readonly ok: true; readonly query: SearchQuery }
  | { readonly ok: false; readonly code: SearchQueryErrorCode; readonly message: string }

export interface SearchQueryInput {
  readonly q?: string | null
  readonly tag?: string | null
  readonly source?: string | null
  readonly category?: string | null
  readonly range?: string | null
  readonly sort?: string | null
  readonly limit?: string | number | null
  readonly offset?: string | number | null
}

function hasLoneSurrogate(text: string): boolean {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text)
}

function optional(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function integer(value: string | number | null | undefined): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? value : undefined
  if (value === null || value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) ? parsed : undefined
}

export function parseSearchQuery(input: SearchQueryInput): SearchQueryResult {
  const rawTerm = input.q ?? ''
  if (rawTerm.length > SEARCH_QUERY_MAX_LENGTH) {
    return { ok: false, code: 'query_too_long', message: '查询过长（上限 ' + String(SEARCH_QUERY_MAX_LENGTH) + ' 字符）' }
  }
  if (hasLoneSurrogate(rawTerm)) {
    return { ok: false, code: 'invalid_utf8', message: '查询包含损坏的 Unicode 字符' }
  }
  const term = rawTerm.trim()
  if (term.length > SEARCH_TERM_MAX_LENGTH) {
    return { ok: false, code: 'term_too_long', message: '关键词过长（上限 ' + String(SEARCH_TERM_MAX_LENGTH) + ' 字符）' }
  }

  const rawRange = optional(input.range)
  const range = rawRange === undefined ? null : parseTimeRange(rawRange)
  if (rawRange !== undefined && range === null) {
    return { ok: false, code: 'bad_range', message: '时间范围只能是 1d / 7d / 30d' }
  }

  const rawSort = optional(input.sort) ?? 'relevance'
  if (rawSort !== 'relevance' && rawSort !== 'time') {
    return { ok: false, code: 'bad_sort', message: '排序只能是 relevance / time' }
  }

  const rawLimit = input.limit
  const limit = rawLimit === null || rawLimit === undefined ? 50 : integer(rawLimit)
  if (limit === undefined || limit < 1 || limit > SEARCH_LIMIT_MAX) {
    return { ok: false, code: 'bad_limit', message: 'limit 必须是 1..' + String(SEARCH_LIMIT_MAX) + ' 的整数' }
  }
  const rawOffset = input.offset
  const offset = rawOffset === null || rawOffset === undefined ? 0 : integer(rawOffset)
  if (offset === undefined || offset < 0) {
    return { ok: false, code: 'bad_offset', message: 'offset 必须是非负整数' }
  }

  return {
    ok: true,
    query: {
      term,
      ...(optional(input.tag) === undefined ? {} : { tag: optional(input.tag) }),
      ...(optional(input.source) === undefined ? {} : { source: optional(input.source) }),
      ...(optional(input.category) === undefined ? {} : { category: optional(input.category) }),
      range,
      sort: rawSort as SearchSort,
      limit,
      offset,
    },
  }
}
