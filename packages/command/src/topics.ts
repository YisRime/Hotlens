import { countBoardTopics, getTopicBreakdowns, listBoardTopics, type BoardOrder, type HotlensDatabase } from '@hotlens/database'

import { printJson } from './output'

const STATUSES = ['active', 'faded', 'any'] as const

const ORDERS = ['score', 'heat', 'time'] as const

export function parseTopicOrder(raw: string | undefined): BoardOrder | null {
  if (raw === undefined) return 'score'
  return (ORDERS as readonly string[]).includes(raw) ? (raw as BoardOrder) : null
}

export function parseTopicDay(
  raw: string | undefined,
): { ok: true; day: string | undefined } | { ok: false } {
  if (raw === undefined) return { ok: true, day: undefined }
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? { ok: true, day: raw } : { ok: false }
}

export function parseTopicStatus(raw: string | undefined): 'active' | 'faded' | 'any' | null {
  if (raw === undefined) return 'active'
  return (STATUSES as readonly string[]).includes(raw) ? (raw as 'active' | 'faded' | 'any') : null
}

export function runTopics(
  database: HotlensDatabase,
  options: {
    limit: number

    offset?: number
    status: 'active' | 'faded' | 'any'
    orderBy?: BoardOrder
    day?: string

    lastSeenSince?: number | null
    json: boolean

    explain?: boolean
  },
): number {
  const lastSeenSince = options.lastSeenSince ?? undefined
  const topics = listBoardTopics(database, {
    limit: Math.max(1, options.limit),
    offset: options.offset ?? 0,
    status: options.status,
    orderBy: options.orderBy,
    day: options.day,
    ...(lastSeenSince === undefined ? {} : { lastSeenSince }),
  })

  const breakdowns =
    options.explain === true ? getTopicBreakdowns(database, topics.map((topic) => topic.id)) : null

  if (options.json) {
    printJson(
      breakdowns === null
        ? topics
        : topics.map((topic) => ({ ...topic, breakdown: breakdowns.get(topic.id) ?? null })),
    )
    return 0
  }

  const filtered =
    options.day !== undefined || lastSeenSince !== undefined || options.status !== 'active'
  if (topics.length === 0) {
    if (filtered) {
      const why = [
        options.status === 'active' ? '' : '状态 ' + options.status,
        options.day === undefined ? '' : '首发日 ' + options.day,
        lastSeenSince === undefined ? '' : '最近还出现过',
      ]
        .filter((part) => part !== '')
        .join(' · ')
      const totalAny = countBoardTopics(database, 'any')
      process.stdout.write(
        '当前筛选（' +
          why +
          '）下没有话题。' +
          (totalAny === 0
            ? '库里还没有任何话题，先跑一次 `hotlens run`。\n'
            : '库里共 ' + String(totalAny) + ' 个话题，试试放宽或去掉筛选。\n'),
      )
      return 0
    }

    const totalAny = countBoardTopics(database, 'any')
    if (totalAny === 0) {
      process.stdout.write('没有话题。跑一次 `hotlens run` 就有了。\n')
      return 0
    }
    process.stdout.write(
      '看板上没有活跃话题（默认只看 active）。库里共 ' +
        String(totalAny) +
        ' 个话题，都已退场——用 `--status faded` 或 `--status any` 查看，网页端见 /faded。\n',
    )
    return 0
  }

  const label = options.status === 'active' ? '活跃' : options.status === 'faded' ? '已退场' : '全部'
  const scope =
    (options.day === undefined ? '' : ' · ' + options.day) +
    (lastSeenSince === undefined ? '' : ' · 最近还出现过')

  const total = countBoardTopics(database, options.status, options.day, lastSeenSince)
  const lines: string[] = [
    '看板话题（' + label + scope + '）：显示 ' + String(topics.length) + ' 个 / 共 ' + String(total) + ' 个',
  ]

  for (const topic of topics) {
    const when = new Date(topic.firstSeenAt * 1000).toISOString().slice(0, 10)
    lines.push(
      '  ' +
        topic.score.toFixed(2) +
        '  ' +
        topic.canonicalTitle +
        '\n     ' +
        String(topic.platformCount) +
        ' 个平台 · 首发 ' +
        when +
        ' · ' +
        topic.id,
    )

    if (breakdowns !== null) {
      const breakdown = breakdowns.get(topic.id)
      lines.push(
        breakdown === null || breakdown === undefined
          ? '     （没有分数拆解：老库或坏数据）'
          : '     拆解：热度 ' +
              breakdown.heat.toFixed(2) +
              '（归一化 ' +
              breakdown.heatNorm.toFixed(2) +
              '）' +
              ' · 新鲜度 ' +
              breakdown.freshness.toFixed(2) +
              ' · 源权重 ' +
              breakdown.sourceWeight.toFixed(2) +
              ' · 个人 ' +
              breakdown.personal.toFixed(2) +
              (breakdown.matchedFilters.length === 0
                ? ''
                : ' · 命中规则 ' + breakdown.matchedFilters.join('、')) +
              ' · 扣分 ' +
              breakdown.penalty.toFixed(2),
      )
    }
  }

  process.stdout.write(lines.join('\n') + '\n')
  return 0
}
