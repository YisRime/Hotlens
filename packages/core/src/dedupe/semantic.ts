import { cleanTitle, splitTextRuns } from '../fingerprint/title'
import { canonicalNumericTokens } from './similarity'

const PREDICATE_WORDS: readonly string[] = [
  '正式', '今日', '昨天', '将于', '即将', '计划', '已经', '目前',
  '开始', '完成', '开讲', '推送',
  '发布', '推出', '上线', '亮相', '开售', '发售',
  '宣布', '官宣', '启动', '开启', '举办', '举行', '召开',
  '推迟', '延期', '终止', '停止', '恢复',
  '收购', '并购', '买下', '起诉', '控告', '索赔',
]

const CONCEPT_FAMILIES: readonly (readonly [string, RegExp])[] = [
  ['launch', /发布|推出|上线|亮相|开售|发售/],
  ['resign', /卸任|辞职|离职|退休|辞去|交出.*帅印/],
  ['sue', /起诉|诉讼|告上法庭|控告|索赔/],
  ['acquire', /收购|并购|买下|合并/],
  ['price_up', /涨价|上调|提价/],
  ['price_down', /降价|下调|跌价/],
  ['layoff', /裁员|减员/],
  ['halt', /停产|停工|停摆/],
  ['resume', /复产|复工|恢复生产/],
  ['earnings', /财报|业绩|营收|利润|净利/],
  ['ipo', /IPO|发行价|招股|募资|挂牌/i],
]

const LATIN_STOPWORDS: ReadonlySet<string> = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'with', 'will',
  'its', 'new', 'is', 'are', 'at', 'by', 'from', 'as', 'up', 'out',
])

const VERSION_SUFFIX = /^[a-z0-9.]+$/

export interface SemanticCandidate {
  readonly candidate: boolean
  readonly score: number
  readonly reasons: readonly string[]
}

export function titleSkeleton(title: string): string {
  let text = cleanTitle(title)
  for (const word of PREDICATE_WORDS) text = text.split(word).join('')
  return text.replace(/[^\p{Letter}\p{Number}]+/gu, '')
}

const PREDICATE_GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ['launch', ['发布', '推出', '上线', '亮相', '开售', '发售']],
  ['delay', ['推迟', '延期']],
  ['halt', ['终止', '停止', '停产', '停工']],
  ['resume', ['恢复', '复产', '复工']],
  ['acquire', ['收购', '并购', '买下']],
  ['sue', ['起诉', '控告', '索赔']],
  ['price_up', ['涨价', '提价', '上调']],
  ['price_down', ['降价', '下调']],
  ['layoff', ['裁员']],
]

export function predicateGroups(title: string): ReadonlySet<string> {
  const text = cleanTitle(title)
  const groups = new Set<string>()
  for (const [group, words] of PREDICATE_GROUPS) {
    if (words.some((word) => text.includes(word))) groups.add(group)
  }
  return groups
}

export function samePredicateGroups(
  a: string,
  b: string,
  leftGroups?: ReadonlySet<string>,
  rightGroups?: ReadonlySet<string>,
): boolean {
  const left = leftGroups ?? predicateGroups(a)
  const right = rightGroups ?? predicateGroups(b)
  if (left.size === 0 || right.size === 0) return true
  if (left.size !== right.size) return false
  for (const group of left) if (!right.has(group)) return false
  return true
}

export function skeletonMatch(
  a: string,
  b: string,
  leftSkeleton?: string,
  rightSkeleton?: string,
  leftGroups?: ReadonlySet<string>,
  rightGroups?: ReadonlySet<string>,
): boolean {
  const left = leftSkeleton ?? titleSkeleton(a)
  const right = rightSkeleton ?? titleSkeleton(b)
  if (left.length < 5 || left !== right) return false
  return samePredicateGroups(a, b, leftGroups, rightGroups)
}

const ENTITY_ALIASES: readonly (readonly [string, string])[] = [
  ['谷歌', 'google'], ['Google', 'google'],
  ['苹果', 'apple'], ['Apple', 'apple'],
  ['微软', 'microsoft'], ['Microsoft', 'microsoft'],
  ['英伟达', 'nvidia'], ['NVIDIA', 'nvidia'], ['Nvidia', 'nvidia'],
  ['特斯拉', 'tesla'], ['Tesla', 'tesla'],
  ['字节跳动', 'bytedance'], ['ByteDance', 'bytedance'],
  ['OpenAI', 'openai'], ['openai', 'openai'],
]

function contentTokens(title: string): ReadonlySet<string> {
  const tokens = new Set<string>()
  const skeleton = titleSkeleton(title)
  for (const run of splitTextRuns(skeleton)) {
    if (!run.cjk) {
      if (run.text.length >= 2 && !LATIN_STOPWORDS.has(run.text)) tokens.add(run.text)
      continue
    }
    if (run.text.length === 1) tokens.add(run.text)
    for (let i = 0; i + 2 <= run.text.length; i += 1) tokens.add(run.text.slice(i, i + 2))
  }
  for (const number of canonicalNumericTokens(title)) tokens.add('#' + number)
  const text = cleanTitle(title).toLowerCase()
  for (const [alias, canonical] of ENTITY_ALIASES) {
    if (text.includes(alias.toLowerCase())) tokens.add('@' + canonical)
  }
  return tokens
}

export function titleConcepts(title: string): ReadonlySet<string> {
  const concepts = new Set<string>()
  for (const [name, pattern] of CONCEPT_FAMILIES) {
    if (pattern.test(title)) concepts.add(name)
  }
  return concepts
}

function dice(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  if (left.size === 0 || right.size === 0) return 0
  let shared = 0
  for (const token of left) if (right.has(token)) shared += 1
  return (2 * shared) / (left.size + right.size)
}

export function semanticCandidate(a: string, b: string): SemanticCandidate {
  const reasons: string[] = []
  const skeletonA = titleSkeleton(a)
  const skeletonB = titleSkeleton(b)

  const hasVersionSuffix =
    skeletonA.length > 0 &&
    skeletonB.length > 0 &&
    (skeletonA.startsWith(skeletonB) || skeletonB.startsWith(skeletonA)) &&
    VERSION_SUFFIX.test(skeletonA.startsWith(skeletonB) ? skeletonA.slice(skeletonB.length) : skeletonB.slice(skeletonA.length))
  if (hasVersionSuffix) {
    return { candidate: false, score: 0, reasons: ['version_suffix'] }
  }

  if (skeletonA !== '' && skeletonA === skeletonB) {
    return { candidate: true, score: 1, reasons: ['skeleton'] }
  }

  if (!samePredicateGroups(a, b)) {
    return { candidate: false, score: 0, reasons: ['direction'] }
  }

  const left = contentTokens(a)
  const right = contentTokens(b)
  const score = dice(left, right)
  const conceptsLeft = titleConcepts(a)
  const conceptsRight = titleConcepts(b)
  const sharedConcepts = [...conceptsLeft].filter((concept) => conceptsRight.has(concept))
  if (sharedConcepts.length > 0) reasons.push('concept:' + sharedConcepts.join('+'))

  const sharedNumbers = [...left].filter((token) => token.startsWith('#') && right.has(token))
  if (sharedNumbers.length > 0) reasons.push('number')

  const shared = [...left].filter((token) => right.has(token))
  const sharedAliases = shared.filter((token) => token.startsWith('@'))
  const containment = shared.length === 0 ? 0 : shared.length / Math.min(left.size, right.size)
  const strongShared = shared.filter(
    (token) => !token.startsWith('@') && (token.startsWith('#') || !/\p{Script=Han}/u.test(token)),
  )

  if (strongShared.length > 0 && containment >= 0.6 && score >= 0.2) reasons.push('containment')

  if (sharedAliases.length > 0 && (sharedNumbers.length > 0 || score >= 0.3)) {
    reasons.push('alias')
  }
  const candidate =
    (sharedConcepts.length > 0 && score >= 0.25) ||
    (sharedNumbers.length > 0 && score >= 0.4) ||
    reasons.includes('alias') ||
    reasons.includes('containment')
  return { candidate, score, reasons }
}
