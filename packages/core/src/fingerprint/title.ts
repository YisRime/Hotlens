export const CLICKBAIT_WORDS: readonly string[] = [
  '重磅消息',
  '重磅来袭',
  '重磅',
  '突发',
  '独家首发',
  '独家',
  '速看',
  '速递',
  '刚刚',
  '震惊',
  '刷屏',
  '炸裂',
  '杀疯了',
  '泪目',
  '一文看懂',
  '定了',
  '来了',
  '官宣',
]

const EMOJI_RANGES: readonly (readonly [number, number])[] = [
  [0x1f000, 0x1faff],
  [0x2600, 0x27bf],
  [0x2b00, 0x2bff],
  [0x1f1e6, 0x1f1ff],
  [0xfe00, 0xfe0f],
]

function isEmojiCodePoint(codePoint: number): boolean {
  return EMOJI_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end)
}

const CN_DIGIT_CHARS: Readonly<Record<string, number>> = {
  零: 0,
  〇: 0,
  一: 1,
  壹: 1,
  二: 2,
  贰: 2,
  两: 2,
  三: 3,
  叁: 3,
  四: 4,
  肆: 4,
  五: 5,
  伍: 5,
  六: 6,
  陆: 6,
  七: 7,
  柒: 7,
  八: 8,
  捌: 8,
  九: 9,
  玖: 9,
}

const CN_UNIT_CHARS: Readonly<Record<string, number>> = {
  十: 10,
  拾: 10,
  百: 100,
  佰: 100,
  千: 1000,
  仟: 1000,
}

const CN_WAN_CHARS: ReadonlySet<string> = new Set(['万', '萬'])
const CN_YI_CHARS: ReadonlySet<string> = new Set(['亿', '億'])

const CN_NUMERAL_RUN = /[零〇一壹二贰两三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟万萬亿億]+/gu

const NUMERIC_SUFFIXES: ReadonlySet<string> = new Set([
  '倍', '成', '折', '个', '年', '月', '日', '天', '号', '周', '季',
  '版', '代', '级', '届', '轮', '场', '种', '项', '条', '篇', '款',
  '家', '台', '辆', '架', '艘', '名', '位', '人', '次', '元', '块',
  '米', '吨', '寸', '屏', '核', '瓦', '伏', '赫',
])

const CJK_PATTERN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

const ALPHANUMERIC = /[\p{L}\p{N}]/u

const DECIMAL_POINT = /(?<=\d)\.(?=\d)/gu

function parseChineseNumber(run: string): number | null {
  let total = 0
  let section = 0
  let number = 0
  let seen = false

  for (const char of run) {
    const digit = CN_DIGIT_CHARS[char]
    if (digit !== undefined) {
      number = digit
      seen = true
      continue
    }

    const unit = CN_UNIT_CHARS[char]
    if (unit !== undefined) {

      if (number === 0) number = 1
      section += number * unit
      number = 0
      seen = true
      continue
    }

    if (CN_WAN_CHARS.has(char)) {
      section += number
      total += section * 10000
      section = 0
      number = 0
      seen = true
      continue
    }

    if (CN_YI_CHARS.has(char)) {
      section += number
      total = (total + section) * 100000000
      section = 0
      number = 0
      seen = true
      continue
    }

    return null
  }

  return seen ? total + section + number : null
}

function stripEmoji(text: string): string {
  let result = ''
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0
    if (!isEmojiCodePoint(codePoint)) result += char
  }
  return result
}

function stripClickbait(text: string): string {
  let result = text
  const words = [...CLICKBAIT_WORDS].sort((a, b) => b.length - a.length)
  for (const word of words) {
    result = result.split(word).join('')
  }
  return result
}

function shouldConvertNumerals(run: string, text: string, index: number): boolean {

  if (run.length === 1 && (CN_WAN_CHARS.has(run) || CN_YI_CHARS.has(run))) return false
  if (run.length >= 2) return true
  const next = text[index + run.length]
  return next !== undefined && NUMERIC_SUFFIXES.has(next)
}

function normalizeChineseNumbers(text: string): string {
  return text.replace(CN_NUMERAL_RUN, (run, offset: number) => {
    if (!shouldConvertNumerals(run, text, offset)) return run
    const value = parseChineseNumber(run)
    return value === null ? run : String(value)
  })
}

function stripNonAlphanumeric(text: string): string {
  let result = ''
  for (const char of text) {
    if (ALPHANUMERIC.test(char)) result += char
  }
  return result
}

function stripPunctuation(text: string): string {
  return text
    .split(DECIMAL_POINT)
    .map(stripNonAlphanumeric)
    .join('.')
}

export function cleanTitle(title: string): string {
  const normalized = title.normalize('NFKC')
  const withoutEmoji = stripEmoji(normalized)
  const lowercased = withoutEmoji.toLowerCase()
  const withoutClickbait = stripClickbait(lowercased)
  const withoutChineseNumbers = normalizeChineseNumbers(withoutClickbait)
  return stripPunctuation(withoutChineseNumbers)
}

export interface TextRun {
  readonly text: string
  readonly cjk: boolean
}

export function splitTextRuns(text: string): TextRun[] {
  const runs: TextRun[] = []
  let current = ''
  let currentCjk: boolean | null = null

  for (const char of text) {
    const isCjk = CJK_PATTERN.test(char)
    if (currentCjk === null || isCjk === currentCjk) {
      current += char
      currentCjk = isCjk
      continue
    }
    runs.push({ text: current, cjk: currentCjk })
    current = char
    currentCjk = isCjk
  }

  if (current !== '' && currentCjk !== null) {
    runs.push({ text: current, cjk: currentCjk })
  }
  return runs
}

export function shingleTitle(cleanedTitle: string): string[] {
  const shingles: string[] = []

  for (const run of splitTextRuns(cleanedTitle)) {
    if (!run.cjk) {
      if (run.text !== '') shingles.push(run.text)
      continue
    }
    if (run.text.length < 2) {
      shingles.push(run.text)
      continue
    }
    for (let i = 0; i + 1 < run.text.length; i += 1) {
      shingles.push(run.text.slice(i, i + 2))
    }
  }

  return shingles
}
