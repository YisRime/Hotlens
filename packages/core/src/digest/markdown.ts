export type DigestWindow = 'daily' | 'weekly'

export interface DigestEntry {
  readonly title: string
  readonly url: string
  readonly heat: number
  readonly platformCount: number

  readonly platforms: readonly string[]
  readonly firstSeenAt: number
}

export interface DigestHeadline {
  readonly title: string
  readonly url: string
  readonly sourceName: string
  readonly sourceId: string

  readonly rankInSource: number | null
}

export interface DigestInput {
  readonly window: DigestWindow

  readonly startedAt: number

  readonly endedAt: number

  readonly timezone: string

  readonly topN: number
  readonly entries: readonly DigestEntry[]

  readonly headlines?: readonly DigestHeadline[]

  readonly commentary?: string
}

const MS_PER_SECOND = 1000

const FALLBACK_TIMEZONE = 'UTC'

export function formatUnixSeconds(unixSeconds: number, timezone: string): string {
  const date = new Date(unixSeconds * MS_PER_SECOND)
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }

  let parts: string
  try {
    parts = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: timezone }).format(date)
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', {
      ...options,
      timeZone: FALLBACK_TIMEZONE,
    }).format(date)
  }

  return parts.replace(',', '')
}

function windowLabel(input: DigestInput): string {
  const from = formatUnixSeconds(input.startedAt, input.timezone)
  const to = formatUnixSeconds(input.endedAt, input.timezone)
  return input.window === 'daily' ? `日报 ${from.slice(0, 10)}` : `周报 ${from.slice(0, 10)} ~ ${to.slice(0, 10)}`
}

function summaryLine(input: DigestInput): string {
  const platforms = new Set<string>()
  for (const entry of input.entries) {
    for (const platform of entry.platforms) {
      platforms.add(platform)
    }
  }

  const fresh = input.entries.filter((entry) => entry.firstSeenAt >= input.startedAt).length
  const freshNote = fresh === 0 ? '' : ' · 其中 ' + String(fresh) + ' 个新出现'
  return `> ${input.entries.length} 个话题 · 覆盖 ${platforms.size} 个平台${freshNote} · 数据全部在本机`
}

export function renderDigestMarkdown(input: DigestInput): string {
  const lines: string[] = []
  lines.push('# HotLens ' + windowLabel(input))
  lines.push('')
  lines.push(summaryLine(input))
  lines.push('')

  const commentary = (input.commentary ?? '').trim()
  if (commentary !== '') {
    lines.push('> ' + commentary)
    lines.push('')
  }

  const top = input.entries.slice(0, Math.max(0, input.topN))
  if (top.length === 0) {
    lines.push('这个时间窗里没有跨平台话题。')
    lines.push('')
  }

  top.forEach((entry, index) => {
    lines.push(`## ${index + 1}. ${entry.title}`)
    lines.push('')
    lines.push(
      `- ${entry.platformCount} 个平台在讨论 · 热度 ${Math.round(entry.heat)} · 首发 ${formatUnixSeconds(entry.firstSeenAt, input.timezone)}${entry.firstSeenAt >= input.startedAt ? ' · 新出现' : ''}`,
    )
    if (entry.platforms.length > 0) {
      lines.push('- 平台：' + entry.platforms.join('、'))
    }
    lines.push('- 链接：' + entry.url)
    lines.push('')
  })

  const headlines = input.headlines ?? []
  if (headlines.length > 0) {
    lines.push('## 各站头条')
    lines.push('')
    for (const headline of headlines) {
      const rank = headline.rankInSource === null ? '' : ' #' + String(headline.rankInSource)
      lines.push(
        '- **' + headline.sourceName + '**' + rank + '：' + headline.title + ' — ' + headline.url,
      )
    }
    lines.push('')
  }

  return lines.join('\n')
}
