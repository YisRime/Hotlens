import { cleanTitle } from '../fingerprint/title'

export interface SuggestTopic {
  readonly id: string
  readonly title: string
  readonly score: number
  readonly tags?: readonly string[]
}

export interface TopicSuggestion {
  readonly id: string
  readonly title: string
  readonly score: number
  readonly reasons: readonly string[]
}

export type QueryFixKind = 'tag' | 'source' | 'category' | 'alias' | 'clear'
export interface QueryFix {
  readonly kind: QueryFixKind
  readonly label: string

  readonly value: string
}

const ALIASES: readonly (readonly [string, readonly string[]])[] = [
  ['人工智能', ['ai', 'artificial intelligence']],
  ['大语言模型', ['llm', '大模型']],
  ['数据库', ['db', 'sql']],
  ['开源', ['open source', 'oss']],
  ['安全', ['security', '漏洞']],
]

function grams(title: string): Set<string> {
  const cleaned = cleanTitle(title)
  const result = new Set<string>()
  for (let index = 0; index < cleaned.length - 1; index += 1) result.add(cleaned.slice(index, index + 2))
  if (cleaned.length === 1) result.add(cleaned)
  return result
}

function normalizedTags(tags: readonly string[] | undefined): string[] {
  return (tags ?? []).map((tag) => tag.trim().toLowerCase()).filter((tag) => tag !== '')
}

export function suggestRelatedTopics(
  query: { readonly title: string; readonly tags?: readonly string[] },
  candidates: readonly SuggestTopic[],
  limit = 5,
): TopicSuggestion[] {
  const max = Math.max(0, limit)
  if (max === 0) return []
  const queryTags = new Set(normalizedTags(query.tags))
  const queryGrams = grams(query.title)
  const matches: { suggestion: TopicSuggestion; weight: number }[] = []

  for (const candidate of candidates) {
    const sharedTags = normalizedTags(candidate.tags).filter((tag) => queryTags.has(tag))
    const candidateGrams = grams(candidate.title)
    const sharedGrams: string[] = []
    for (const gram of candidateGrams) if (queryGrams.has(gram)) sharedGrams.push(gram)
    const shorter = Math.min(queryGrams.size, candidateGrams.size)
    const ratio = shorter === 0 ? 0 : sharedGrams.length / shorter
    if (sharedTags.length === 0 && (sharedGrams.length < 2 || ratio < 0.25)) continue

    const reasons: string[] = []
    if (sharedTags.length > 0) reasons.push('共享标签：' + sharedTags.slice(0, 3).join('、'))
    if (sharedGrams.length > 0) reasons.push('标题共同片段：' + sharedGrams.slice(0, 3).join('、'))
    matches.push({
      suggestion: { id: candidate.id, title: candidate.title, score: candidate.score, reasons },
      weight: sharedTags.length * 3 + sharedGrams.length,
    })
  }

  matches.sort(
    (a, b) =>
      b.weight - a.weight ||
      b.suggestion.score - a.suggestion.score ||
      a.suggestion.id.localeCompare(b.suggestion.id),
  )
  return matches.slice(0, max).map((entry) => entry.suggestion)
}

export function suggestQueryFixes(
  query: string,
  context: {
    readonly tags?: readonly string[]
    readonly sources?: readonly string[]
    readonly categories?: readonly string[]
    readonly hasFilters?: boolean
  } = {},
): QueryFix[] {
  const needle = query.trim().toLowerCase()
  const fixes: QueryFix[] = []
  if (needle === '') return fixes

  const collect = (kind: 'tag' | 'source' | 'category', values: readonly string[] | undefined): void => {
    for (const value of values ?? []) {
      if (value.trim() === '') continue
      if (value.toLowerCase().includes(needle) || needle.includes(value.toLowerCase())) {
        fixes.push({ kind, label: '试试' + labelOf(kind) + '「' + value + '」', value })
      }
    }
  }
  collect('tag', context.tags)
  collect('source', context.sources)
  collect('category', context.categories)

  for (const [canonical, aliases] of ALIASES) {
    if (aliases.some((alias) => needle === alias || needle.includes(alias))) {
      fixes.push({ kind: 'alias', label: '改用「' + canonical + '」试试', value: canonical })
    }
  }
  if (context.hasFilters === true) {
    fixes.push({ kind: 'clear', label: '去掉筛选条件再搜', value: '' })
  }
  return fixes.slice(0, 5)
}

function labelOf(kind: 'tag' | 'source' | 'category'): string {
  if (kind === 'tag') return '标签'
  if (kind === 'source') return '来源'
  return '分类'
}
