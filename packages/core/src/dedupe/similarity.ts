import { cleanTitle, splitTextRuns } from '../fingerprint/title'

const MIN_CHINESE_ENTITY_LENGTH = 4

export function extractEntities(title: string): ReadonlySet<string> {
  const entities = new Set<string>()

  for (const run of splitTextRuns(cleanTitle(title))) {
    if (!run.cjk) {
      if (run.text !== '') entities.add(run.text)
      continue
    }
    if (run.text.length < MIN_CHINESE_ENTITY_LENGTH) continue
    for (let i = 0; i + MIN_CHINESE_ENTITY_LENGTH <= run.text.length; i += 1) {
      entities.add(run.text.slice(i, i + MIN_CHINESE_ENTITY_LENGTH))
    }
  }

  return entities
}

const NUMERIC_UNIT_PATTERN = 'mah|mm|nm|ghz|mhz|khz|hz|kw|gb|tb|mb|kb|kg|ms|fps|b|k|m|g|t|d|w|v|%'

export function numericTokens(title: string): readonly string[] {
  const pattern = new RegExp('\\d+(?:\\.\\d+)?(?:' + NUMERIC_UNIT_PATTERN + ')?', 'g')
  return [...cleanTitle(title).matchAll(pattern)].map((match) => match[0].toLowerCase())
}

export function normalizeNumericToken(raw: string): string {
  const match = /^(\d+(?:\.\d+)?)(.*)$/.exec(raw)
  if (match === null) return raw
  const decimal = (match[1] ?? '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  return decimal + (match[2] ?? '')
}

const SHOPPING_DAY: Readonly<Record<string, number>> = { 十一: 11, 十二: 12 }

export function canonicalizeNumericText(title: string): string {
  return cleanTitle(title)
    .replace(/双\s*(十[一二]|\d{1,2})/g, (_match, raw: string) => {
      const value = SHOPPING_DAY[raw] ?? Number(raw)
      return Number.isFinite(value) && value > 0 ? value + '.' + value : raw
    })
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1.$2')
    .replace(/(\d+)\.(\d+)/g, (_match, whole: string, fraction: string) => {
      const trimmed = fraction.replace(/0+$/, '')
      return trimmed === '' ? whole : whole + '.' + trimmed
    })
}

export function stripTrailingQualifier(title: string): string {
  return canonicalizeNumericText(title).replace(
    /\s*[（(【[]\s*(?:官方|快讯|独家|视频|图文|编译|原文|更新|图集|直播|组图)\s*[）)】\]]\s*$/u,
    '',
  )
}

export function canonicalNumericTokens(title: string): readonly string[] {
  return numericTokens(canonicalizeNumericText(title)).map(normalizeNumericToken)
}

export function hasNumericConflict(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false
  const left = new Set(a)
  const right = new Set(b)

  const extraLeft = [...left].some((token) => !right.has(token))
  const extraRight = [...right].some((token) => !left.has(token))
  return extraLeft && extraRight
}

export interface NumericConflictDetail {
  readonly token: string
  readonly lowRisk: boolean
}

export function lowRiskNumericTokens(title: string): ReadonlySet<string> {
  const canonical = canonicalizeNumericText(title)
  const tokens = new Set<string>()
  for (const match of canonical.matchAll(/第\s*(\d+(?:\.\d+)?)/g)) {
    tokens.add(normalizeNumericToken(match[1] ?? ''))
  }
  for (const match of canonical.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) {
    tokens.add(match[1] ?? '')
  }
  return tokens
}

export function numericConflictDetails(
  a: readonly string[],
  b: readonly string[],
  aTitle = '',
  bTitle = '',
): readonly NumericConflictDetail[] {
  if (a.length === 0 || b.length === 0) return []
  const left = new Set(a)
  const right = new Set(b)

  const extraLeft = [...left].some((token) => !right.has(token))
  const extraRight = [...right].some((token) => !left.has(token))
  if (!extraLeft || !extraRight) return []
  const low = new Set([...lowRiskNumericTokens(aTitle), ...lowRiskNumericTokens(bTitle)])
  const details: NumericConflictDetail[] = []
  for (const token of left) if (!right.has(token)) details.push({ token, lowRisk: low.has(token) })
  for (const token of right) if (!left.has(token)) details.push({ token, lowRisk: low.has(token) })
  return details
}

const EQUIVALENT_GROUPS: readonly (readonly string[])[] = [
  ['发布', '推出', '上线', '亮相', '开售', '发售'],
  ['推迟', '延期'],
  ['终止', '停止'],
  ['官宣', '宣布'],
  ['涨价', '提价', '上调'],
  ['降价', '下调'],
]

function isEquivalentTitles(a: string, b: string): boolean {
  return EQUIVALENT_GROUPS.some((group) => {
    const head = group[0]
    if (head === undefined) return false
    const canonical = (title: string): string => {
      let text = title
      for (const word of group.slice(1)) text = text.split(word).join(head)
      return text
    }
    return canonical(a) === canonical(b)
  })
}

function commonPrefixLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length)
  let index = 0
  while (index < limit && (a[index] ?? '') === (b[index] ?? '')) index += 1
  return index
}

function commonSuffixLength(a: string, b: string, prefixLength: number): number {
  const limit = Math.min(a.length, b.length) - prefixLength
  let index = 0
  while (
    index < limit &&
    (a[a.length - 1 - index] ?? '') === (b[b.length - 1 - index] ?? '')
  ) {
    index += 1
  }
  return index
}

export function hasShortSwapConflict(a: string, b: string): boolean {
  const prefix = commonPrefixLength(a, b)
  const suffix = commonSuffixLength(a, b, prefix)
  const leftMiddle = a.slice(prefix, a.length - suffix)
  const rightMiddle = b.slice(prefix, b.length - suffix)

  if (leftMiddle === '' || rightMiddle === '') return false
  if (isEquivalentTitles(a, b)) return false

  if (leftMiddle.length <= 3 && rightMiddle.length <= 3) return true

  const latin = /^[A-Za-z]+$/
  if (latin.test(leftMiddle) && latin.test(rightMiddle)) return true

  const cjk = /^[\u4e00-\u9fff]+$/
  if (
    cjk.test(leftMiddle) &&
    cjk.test(rightMiddle) &&
    leftMiddle.length >= 4 &&
    rightMiddle.length >= 4 &&
    leftMiddle.length <= 8 &&
    rightMiddle.length <= 8
  ) {
    for (const char of leftMiddle) {
      if (rightMiddle.includes(char)) return false
    }
    return true
  }

  return false
}

const CROSS_LANGUAGE_STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'with', 'will', 'its',
  'new', 'is', 'are', 'at', 'by', 'from', 'as', 'up', 'out', 'ai', 'ceo',
  'inc', 'corp', 'company', 'platform', 'chip', 'model', 'launch', 'launches',
  'announces', 'unveils', 'prices', 'price', 'proved', 'prove', 'claimed',
  'claim', 'solution', 'human', 'year', 'old',
])

const CROSS_LANGUAGE_SUBJECTS: ReadonlySet<string> = new Set([
  'apple', 'google', 'nvidia', 'microsoft', 'huawei', 'byd', 'tesla',
  'musk', 'cook', 'boj', 'sony',
])

const CROSS_LANGUAGE_ALIASES: readonly (readonly [RegExp, string])[] = [
  [/苹果公司|苹果/g, 'apple'],
  [/谷歌|Google/g, 'google'],
  [/英伟达|NVIDIA|Nvidia/g, 'nvidia'],
  [/微软|Microsoft/g, 'microsoft'],
  [/华为|Huawei/g, 'huawei'],
  [/比亚迪|BYD/g, 'byd'],
  [/特斯拉|Tesla/g, 'tesla'],
  [/马斯克|Elon\s*Musk/g, 'musk'],
  [/库克|Tim\s*Cook/g, 'cook'],
  [/日本央行|BOJ/g, 'boj'],
  [/索尼|Sony/g, 'sony'],
  [/欧盟|布鲁塞尔|EU/g, 'eu'],
  [/联合国气候大会|COP/g, 'cop'],
  [/数字市场法|DMA/g, 'dma'],
  [/损失基金|气候赔偿基金/g, 'lossfund'],
  [/首次公开募股|initial\s+public\s+offering/g, 'ipo'],
  [/PlayStation\s*5|PS5/gi, 'ps5'],
]

export function crossLanguageTokens(title: string): ReadonlySet<string> {
  let text = title.normalize('NFKC').toLowerCase()
  for (const [pattern, token] of CROSS_LANGUAGE_ALIASES) {
    text = text.replace(pattern, ' ' + token + ' ')
  }
  const tokens = new Set<string>()
  for (const match of text.matchAll(/[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*/g)) {
    const token = (match[0] ?? '').replace(/[.-]+$/, '')
    if (token.length >= 2 && !CROSS_LANGUAGE_STOPWORDS.has(token)) tokens.add(token)
  }
  for (const match of text.matchAll(/\d+(?:\.\d+)?/g)) {
    tokens.add(match[0] ?? '')
  }
  return tokens
}

export function isCrossLanguageSameTitle(
  a: string,
  b: string,
  aTokens: ReadonlySet<string>,
  bTokens: ReadonlySet<string>,
): boolean {
  const aHasCjk = /[一-鿿]/.test(a)
  const bHasCjk = /[一-鿿]/.test(b)
  const aHasLatin = /[a-z]/i.test(a)
  const bHasLatin = /[a-z]/i.test(b)
  const shared = [...aTokens].filter((token) => bTokens.has(token))
  if (shared.length === 0) return false

  const aNumbers = new Set([...aTokens].filter((token) => /^\d/.test(token)))
  const bNumbers = new Set([...bTokens].filter((token) => /^\d/.test(token)))
  if (aNumbers.size > 0 && bNumbers.size > 0) {
    for (const number of aNumbers) if (!bNumbers.has(number)) return false
    for (const number of bNumbers) if (!aNumbers.has(number)) return false
  }

  const product = shared.filter((token) => /\d/.test(token) && /[a-z]/.test(token))
  const scriptDiffers = aHasCjk !== bHasCjk || aHasLatin !== bHasLatin
  if (product.length > 0 && scriptDiffers) return true
  if (!scriptDiffers) return false

  const subjects = shared.filter((token) => CROSS_LANGUAGE_SUBJECTS.has(token))
  const strong = shared.filter(
    (token) => token.length >= 4 && !CROSS_LANGUAGE_SUBJECTS.has(token),
  )
  const numeric = shared.filter((token) => /^\d+(?:\.\d+)?$/.test(token))
  if (subjects.length >= 2) return true
  if (subjects.length >= 1 && (strong.length >= 1 || numeric.length >= 1)) return true
  if (strong.length >= 1 && numeric.length >= 1) return true
  return strong.length >= 2
}

export function countSharedEntities(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0
  for (const entity of a) {
    if (b.has(entity)) shared += 1
  }
  return shared
}

export function longestCommonSubsequence(a: string, b: string): number {
  if (a === '' || b === '') return 0

  let previous = new Array<number>(b.length + 1).fill(0)

  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array<number>(b.length + 1).fill(0)
    for (let j = 1; j <= b.length; j += 1) {
      const diagonal = previous[j - 1] ?? 0
      const above = previous[j] ?? 0
      const left = current[j - 1] ?? 0
      current[j] =
        (a[i - 1] ?? '') === (b[j - 1] ?? '')
          ? diagonal + 1
          : Math.max(above, left)
    }
    previous = current
  }

  return previous[b.length] ?? 0
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  if (a === '') return b.length
  if (b === '') return a.length

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array<number>(b.length + 1).fill(0)
    current[0] = i

    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j] ?? 0
      const left = current[j - 1] ?? 0
      const diagonal = previous[j - 1] ?? 0
      const cost = (a[i - 1] ?? '') === (b[j - 1] ?? '') ? 0 : 1
      current[j] = Math.min(above + 1, left + 1, diagonal + cost)
    }

    previous = current
  }

  return previous[b.length] ?? 0
}
