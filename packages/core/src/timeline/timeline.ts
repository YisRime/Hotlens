import { utcDayKeyOf } from '../time-range'

export interface TimelineItem {
  readonly id: string
  readonly title: string
  readonly sourceId: string
  readonly publishedAt: number | null
}

export interface TimelineEntry extends TimelineItem {
  readonly at: number

  readonly deltaSeconds: number

  readonly sameDayAsPrevious: boolean

  readonly titleChanged: boolean
}

export interface TopicTimeline {
  readonly entries: readonly TimelineEntry[]
  readonly firstAt: number | null
  readonly lastAt: number | null

  readonly sourceCount: number

  readonly titleVariants: number
}

function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ')
}

export function buildTopicTimeline(
  items: readonly TimelineItem[],
  fallbackAt: number,
): TopicTimeline {
  const prepared = items
    .map((item) => ({ item, at: item.publishedAt ?? fallbackAt }))
    .sort((left, right) => left.at - right.at || left.item.id.localeCompare(right.item.id))

  const firstAt = prepared[0]?.at ?? null
  const lastAt = prepared[prepared.length - 1]?.at ?? null
  const entries: TimelineEntry[] = prepared.map(({ item, at }, index) => {
    const previous = index === 0 ? undefined : prepared[index - 1]
    const previousTitle = previous === undefined ? undefined : normalizeTitle(previous.item.title)
    return {
      ...item,
      at,
      deltaSeconds: firstAt === null ? 0 : at - firstAt,
      sameDayAsPrevious:
        previous === undefined ? false : utcDayKeyOf(previous.at) === utcDayKeyOf(at),
      titleChanged:
        previousTitle === undefined ? false : previousTitle !== normalizeTitle(item.title),
    }
  })

  return {
    entries,
    firstAt,
    lastAt,
    sourceCount: new Set(items.map((item) => item.sourceId)).size,
    titleVariants: new Set(items.map((item) => normalizeTitle(item.title))).size,
  }
}
